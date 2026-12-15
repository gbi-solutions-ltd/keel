#!/usr/bin/env python3
"""Measure how full a session's context window is, and write a handoff when it is nearly gone.

Why this is not guesswork. Claude Code writes a JSONL transcript per session, and every assistant
entry carries the usage the API reported for that request. The size of the last request is what the
context window actually held, so occupancy is read rather than estimated:

    input_tokens + cache_creation_input_tokens + cache_read_input_tokens + output_tokens

The cache fields are the important ones and the easy ones to miss. On a long session `input_tokens`
is routinely 1, because everything before the last message is a cache read. A watchdog that looked
only at `input_tokens` would report a session at 99% of its window as using one token.

Sidechain entries are excluded. A subagent runs in its own context that is discarded when it
returns, so counting its usage would report the main thread as full because a subagent read twenty
files, which is the opposite of what delegation does.

All I/O is here: it reads the transcript, profile, Claude Code's settings files, enable marker and
handoff, writes the handoff, reads and writes the .measure, .stop, .window, .compact, .mode and
.warned state files. The enable command writes the project's .claude/settings.local.json and the enable marker.
No network; two commands, `ps` for the process's start and `bin/keel plan status` at PreCompact and SessionStart.
"""

import json
import os
import re
import shlex
import stat
import subprocess
import sys
import tempfile
import time

DEFAULT_WINDOW = 200_000
LONG_WINDOW = 1_000_000
# Claude Code's auto-compact window for an unconfigured 1M session, per its 2.1.334 changelog entry.
DEFAULT_COMPACT_WINDOW = 400_000
# The least auto-compact window Claude Code takes, probed on 2.1.346 (PRD section 14, P9 and P10).
MIN_COMPACT_WINDOW = 100_000
# Claude Code compacts this many tokens below its auto-compact window, at every window probed on
# 2.1.346 (PRD section 14).
COMPACT_BUFFER = 33_000


def _entries(path):
    """Yield parsed transcript entries, skipping anything unparseable or not an object.

    A partially written last line is normal: the hook fires while the session is still appending to
    this file. Skipping a bad line is correct here, where raising would take down a hook that runs
    on every prompt. A line that parses to a list, number or string has no fields to read, so it is
    skipped too.
    """
    try:
        with open(path, "r", encoding="utf-8", errors="replace") as fh:
            for line in fh:
                line = line.strip()
                if not line:
                    continue
                try:
                    d = json.loads(line)
                except ValueError:
                    continue
                if isinstance(d, dict):
                    yield d
    except OSError:
        return


TAIL_BYTES = 512 * 1024


def _tail_entries(path):
    """Parse only the end of the transcript.

    `_measure_parts` runs on every prompt and, at the stop threshold, on tool calls. Parsing a
    multi-megabyte transcript each time would make the watchdog the slowest thing in the session,
    which is a good way to have it turned off. The last assistant turn is by definition at the end
    of the file, so read the last chunk and drop the first line, which is almost certainly cut in
    half.
    """
    try:
        size = os.path.getsize(path)
    except OSError:
        return None
    if size <= TAIL_BYTES:
        return None
    try:
        with open(path, "rb") as fh:
            fh.seek(size - TAIL_BYTES)
            chunk = fh.read()
    except OSError:
        return None
    out = []
    for line in chunk.split(b"\n")[1:]:
        line = line.strip()
        if not line:
            continue
        try:
            d = json.loads(line.decode("utf-8", "replace"))
        except ValueError:
            continue
        if isinstance(d, dict):
            out.append(d)
    return out


def _measure_parts(path):
    """(tokens, model) for the most recent main-thread assistant turn, or (0, ""), from the tail
    where the tail settles it.

    A Claude Code turn in the tail settles the measurement, and so does a compaction boundary after
    it, which measures 0, so the whole file is read only when the tail carries neither. Reporting
    zero there instead would read as an empty context and silence the watchdog when it is needed.
    Parsing the whole file on every cache miss, on UserPromptSubmit and PreToolUse both, is the cost
    _tail_entries exists to avoid; its docstring calls paying it "a good way to have it turned off".
    """
    tail = _tail_entries(path)
    if tail is not None:
        tokens, model = _measure_claude(tail)
        if tokens or any(_compact_boundary(d) for d in tail):
            return tokens, model
    return _measure_claude(_entries(path))


def _compact_boundary(d):
    """Whether this entry is the main thread's record that compaction ran."""
    return d.get("type") == "system" and d.get("subtype") == "compact_boundary" \
        and not d.get("isSidechain")


def _measure_claude(entries):
    tokens, model = 0, ""
    for d in entries:
        # A compaction ends the context the last usage row measured, so nothing is measured past it
        # until a new turn reports usage. Read as current, that row would stop a session compaction
        # has just emptied.
        if _compact_boundary(d):
            tokens = 0
            continue
        if d.get("type") != "assistant" or d.get("isSidechain"):
            continue
        msg = d.get("message")
        if not isinstance(msg, dict):
            continue
        usage = msg.get("usage")
        if not isinstance(usage, dict):
            continue
        tokens = (
            usage.get("input_tokens", 0)
            + usage.get("cache_creation_input_tokens", 0)
            + usage.get("cache_read_input_tokens", 0)
            + usage.get("output_tokens", 0)
        )
        model = msg.get("model") or model
    return tokens, model


UNSUPPORTED = -1

# How many parsed rows transcript_kind reads before it answers "unsupported". Measured, not chosen:
# over the 500 most recent Claude Code transcripts on one machine on 2026-10-31, the first row with
# a Claude Code shape was row 3 to 12, after metadata rows typed mode, queue-operation, last-prompt
# and ai-title. 64 is five times the largest seen.
KIND_ROWS = 64


def transcript_kind(path):
    """"claude" or "unsupported", from the SHAPE of the first KIND_ROWS rows.

    Shape and not a token count, and that distinction is the whole of this function. Deciding by
    "which parser returned a number" calls a perfectly good transcript unsupported whenever it has
    no assistant turn yet, which is the state of every session at its first prompt. The watchdog
    would then announce itself inactive once per session, on a file it understands perfectly well,
    and the message would mean nothing by the second week.

    Sniffing the file is deliberate: a format change is the case that actually bites, and the
    transcript is not a stable interface for hooks.

    STOPS AT THE FIRST ROW THAT ANSWERS, OR AFTER KIND_ROWS. This runs on every prompt, ahead of
    the measurement cache, so it must not be a parse of the whole file: _tail_entries' own docstring
    says doing that on every prompt is how a watchdog gets switched off. A file in another shape has
    no row that answers, so without the bound it is read to the end on every prompt. Deciding on the
    first row instead would call every real transcript unsupported, since they open with metadata.
    """
    for i, d in enumerate(_entries(path)):
        if i >= KIND_ROWS:
            break
        # Claude Code: type-tagged rows carrying a message object.
        if isinstance(d.get("message"), dict) or d.get("type") in ("user", "assistant", "summary"):
            return "claude"
    return "unsupported"


def read_usage(path):
    """Return (tokens, kind). kind is "claude" or "unsupported".

    Never returns 0 for a file whose format it does not recognise. A watchdog that has stopped
    working looks exactly like a session using no context, and that is the silent-gate failure in
    miniature. A recognised transcript with nothing to measure yet is a different thing and returns
    its kind with 0 tokens, because it is not a failure at all.
    """
    kind = transcript_kind(path)
    if kind == "unsupported":
        return (UNSUPPORTED, "unsupported")
    return (_measure_claude(_entries(path))[0], kind)


def _positive_int(value):
    """The value as a positive int, or None when it is not one.

    Both sources are read here and neither is normalised before it arrives: a profile carries an
    int, an environment variable carries a string. `bool` is excluded deliberately, because it is
    an `int` in Python and `True` would otherwise be read as a one token window.
    """
    if isinstance(value, bool):
        return None
    if isinstance(value, int) and value > 0:
        return value
    if isinstance(value, str) and value.isdigit() and int(value) > 0:
        return int(value)
    return None


def _env_window():
    """KEEL_CONTEXT_WINDOW as a positive int, or None where it is unset or not one."""
    return _positive_int(os.environ.get("KEEL_CONTEXT_WINDOW", "").strip())


def window_for(model, observed=0, configured=None):
    """The full context window, inferred where no tool event has reported one.

    _cached_measure uses a tool event's context_window_size instead where Claude Code sends one, and
    takes the thresholds of compaction_point, where compaction fires within the full window, unless
    KEEL_CONTEXT_WINDOW is set. Otherwise the full window cannot be read: a 1M session has
    its model recorded as `claude-opus-5`, with no marker, and no transcript field carries it. On a
    real 2.4MB transcript of 401,247 tokens the first version of this reported 200% of a 200,000
    window, which hard-stops the session immediately, on the sessions with the most room left.

    So, in order:

    1. `KEEL_CONTEXT_WINDOW` wins over everything below, and is used as set apart from the bound in
       step 5. It is the deliberate override: the test suite uses it to force a small window, and a
       session that knows better can do the same. Nothing raises it, and only the bound lowers it.
    2. Observation beats assumption. Occupancy above a tier is proof the window is larger, since the
       API would have refused the request otherwise. This can only correct upward, so it never
       invents room that is not there.
    3. `gates.context_window` is a floor, not a ceiling. It raises the starting point, and step 2
       may raise it further still. It was a ceiling until 2026-08-18, which is why `keel init` did
       not dare write one: a conservative value would have hard-stopped every larger session at 85%
       of it, permanently, with editing the file the only escape. Being a floor, it cannot lower the
       window below the default either: `KEEL_CONTEXT_WINDOW` is the way to force a smaller one, and
       `keel doctor` says so when a profile sets one that is too small to take effect.
    4. Otherwise the model string, then the conservative default.
    5. Nothing above LONG_WINDOW is returned, from any source. It is the largest context window any
       current model offers, checked 2026-08-18, and already the highest value step 2 can reach, so
       the bound adds no ceiling the observed path did not have. A mistyped extra zero is caught
       rather than silencing the watchdog for the life of the project. When a larger model ships,
       this constant moves and both paths follow.

    The residual error is now the other way round: a configured window larger than the true one
    cannot be corrected downward, because occupancy proves a lower bound and never an upper one.
    """
    env = _env_window()
    if env is not None:
        return min(env, LONG_WINDOW)

    window = LONG_WINDOW if "1m" in (model or "").lower() else DEFAULT_WINDOW
    if observed > window:
        window = LONG_WINDOW

    floor = _positive_int(configured)
    if floor is not None and floor > window:
        window = floor
    return min(window, LONG_WINDOW)


def parse_window(value):
    """The value as a positive token count, or None: an int, or digits with an optional k or M.

    These are the forms Claude Code reads from CLAUDE_CODE_AUTO_COMPACT_WINDOW, so a value it would
    use is used here too, and one it would ignore is ignored. A settings file's value is read by
    parse_setting instead, since Claude Code ignores these strings there. `bool` is excluded because
    it is an `int`.
    ASCII digits only: `isascii()` keeps out the non-ASCII digits `str.isdigit` passes and `int`
    would accept, such as "١٢", which `int` reads as 12.
    """
    if isinstance(value, bool):
        return None
    if isinstance(value, int):
        return value if value > 0 else None
    if not isinstance(value, str):
        return None
    s = value.strip()
    scale = {"k": 1_000, "m": 1_000_000}.get(s[-1:].lower(), 1)
    if scale > 1:
        s = s[:-1]
    if not (s.isascii() and s.isdigit()):
        return None
    try:
        return int(s) * scale or None
    except ValueError:  # more digits than int() will convert
        return None


SETTINGS_MAX_BYTES = 1_048_576


def _read_settings(path):
    """The parsed top-level object of one settings file, or None.

    None for a file absent, unreadable, malformed, not an object, over SETTINGS_MAX_BYTES, or not a
    regular file. A FIFO nothing writes to blocks its open for ever, and a link to /dev/zero never
    ends, so either would hang the hook on every prompt. The path is checked before it is opened,
    and the opened descriptor again, without blocking, in case the path changed in between. A link
    to a regular file is read.
    """
    try:
        if not stat.S_ISREG(os.stat(path).st_mode):
            return None
        fd = os.open(path, os.O_RDONLY | getattr(os, "O_NONBLOCK", 0))
        with os.fdopen(fd, "rb") as fh:
            if not stat.S_ISREG(os.fstat(fh.fileno()).st_mode):
                return None
            data = fh.read(SETTINGS_MAX_BYTES + 1)
        if len(data) > SETTINGS_MAX_BYTES:
            return None
        settings = json.loads(data.decode("utf-8"))
    except (OSError, ValueError, RecursionError):
        return None
    return settings if isinstance(settings, dict) else None


def parse_setting(value):
    """A settings file's autoCompactWindow as an int, or None where Claude Code ignores it.

    Claude Code 2.1.346 takes a JSON number with no fractional part, MIN_COMPACT_WINDOW or more, so
    300000 and 300000.0 are read, and a string of any form ("300k", "300000", "auto"), 300000.7 or
    99999 is skipped (PRD section 14, P2 to P9). `bool` is excluded because it is an `int`.
    """
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return None
    if isinstance(value, float) and not value.is_integer():  # NaN and infinity included
        return None
    return int(value) if value >= MIN_COMPACT_WINDOW else None


MODEL_ALIASES = ("opus", "sonnet", "haiku", "fable")


def _model_settings(settings):
    """[(key, value)] for each modelSettings entry of a parsed settings file, in file order, whose
    autoCompactWindow parse_setting reads. A key that is empty, holds a space, or is not printable
    (str.isprintable, so any other whitespace or control character) names no model, and would break
    the lines compact-window prints, so it is passed over.
    """
    per = settings.get("modelSettings") if isinstance(settings, dict) else None
    if not isinstance(per, dict):
        return []
    found = []
    for key, entry in per.items():
        value = parse_setting(entry.get("autoCompactWindow")) if isinstance(entry, dict) else None
        if value and key and key.isprintable() and " " not in key:
            found.append((key, value))
    return found


def _settings_window(path, model=None):
    """One settings file's autoCompactWindow, read by parse_setting, or None.

    With a model, a per-model value whose key names it comes before the top-level one, as Claude
    Code 2.1.346 reads them (PRD section 14, P16 to P19): the key equal to the model id ignoring case
    and a trailing [1m], else a MODEL_ALIASES family the id names as `claude-<alias>-`. Of several
    keys equal to the model id, the first in the file wins. An exact key whose value parse_setting
    skips falls to a matching alias key before the file's top-level value.
    """
    settings = _read_settings(path)
    if not settings:
        return None
    if model:
        def bare(s):
            s = s.lower()
            return s[:-4] if s.endswith("[1m]") else s
        exact = alias = None
        for key, value in _model_settings(settings):
            if bare(key) == bare(model):
                exact = exact or value
            elif key.lower() in MODEL_ALIASES and bare(model).startswith("claude-%s-" % key.lower()):
                alias = alias or value
        if exact or alias:
            return exact or alias
    return parse_setting(settings.get("autoCompactWindow"))


def _settings_files(cwd):
    """[(path, source)]: the settings files compact_window reads, in its order."""
    files = []
    if cwd:
        files += [(os.path.join(cwd, ".claude", "settings.local.json"), ".claude/settings.local.json"),
                  (os.path.join(cwd, ".claude", "settings.json"), ".claude/settings.json")]
    config = os.environ.get("CLAUDE_CONFIG_DIR")
    if config:
        files.append((os.path.join(config, "settings.json"), "CLAUDE_CONFIG_DIR settings"))
    else:
        files.append((os.path.join(os.path.expanduser("~"), ".claude", "settings.json"), "user settings"))
    return files


def _compaction_window(path, session=None):
    """The largest preTokens of the main thread's automatic compactions, or None.

    An automatic compaction fires at or below Claude Code's window, so the context it started from
    is a lower bound on that window, and the largest seen is the closest one. A manual one fires
    wherever the person chose, so it says nothing about the window. Lines are checked for the
    substring before they are parsed, so a long transcript costs one pass of string checks; this
    runs only where the measurement cache misses.

    With a session, the scan starts where the session's last one stopped. Its `compact` state file
    holds `<inode> <offset> <largest>`: the offset is the end of the last complete line, so a torn
    last line is read again once complete, and a transcript replaced or shorter than the offset is
    scanned from the start. A state file that is unusable, or cannot be written, is passed over.
    """
    state = _state_path(session, "compact") if session else None
    best, start, ino = 0, 0, None
    if state:
        try:
            with open(state, encoding="utf-8") as fh:
                ino, start, best = (int(x) for x in fh.read().split())
            if start < 0 or best < 0:
                raise ValueError
        except (OSError, ValueError):
            best, start, ino = 0, 0, None
    try:
        with open(path, "rb") as fh:
            st = os.fstat(fh.fileno())
            if st.st_ino != ino or st.st_size < start:
                best, start = 0, 0
            fh.seek(start)
            end = start
            for raw in fh:
                if raw.endswith(b"\n"):
                    end += len(raw)
                if b"compact_boundary" not in raw:
                    continue
                try:
                    d = json.loads(raw.decode("utf-8", "replace"))
                except (ValueError, RecursionError):  # torn, malformed, or an int over 4300 digits
                    continue
                if not isinstance(d, dict) or not _compact_boundary(d):
                    continue
                meta = d.get("compactMetadata")
                if not isinstance(meta, dict) or meta.get("trigger") != "auto":
                    continue
                pre = meta.get("preTokens")
                # bool is an int, and True would read as a one token window.
                if isinstance(pre, int) and not isinstance(pre, bool):
                    best = max(best, pre)
    except OSError:
        return None
    if state:
        try:
            with open(state, "w", encoding="utf-8") as fh:
                fh.write("%d %d %d" % (st.st_ino, end, best))
        except OSError:
            pass
    return best or None


def compact_window(full, transcript=None, cwd=None, session=None, model=None, guessed=False,
                   new_mode=False):
    """(window, source): the auto-compact window of a session whose full window is `full`.

    The thresholds are taken of compaction_point of this, not of `full`. Claude Code compacts a 1M
    session near 400K, so 70% and 85% of 1M fire at 700K and 850K, long after compaction has already
    rewritten the context the watchdog exists to protect.

    Sources, in the order Claude Code reads them, the first usable value winning:
    CLAUDE_CODE_AUTO_COMPACT_WINDOW, read by parse_window and raised to MIN_COMPACT_WINDOW;
    autoCompactWindow, read by parse_setting, in `cwd`'s .claude/settings.local.json, then
    .claude/settings.json; then in the user settings file, settings.json in CLAUDE_CONFIG_DIR where
    that is set ("CLAUDE_CONFIG_DIR settings"), otherwise in .claude under HOME ("user settings"),
    as lib/harness/claude.sh locates it. Within each file, a per-model value for `model`, the
    session's model id, comes first, and keeps the file's source; with no model none is read. Then
    DEFAULT_COMPACT_WINDOW, "default", when `full` is at least LONG_WINDOW; otherwise `full`
    itself, "full window". Between the settings and the default, the largest automatic compaction in
    `transcript`, "transcript", from _compaction_window. The result is never above a full window a
    tool event reported, or one remembered from it, nor above LONG_WINDOW; a capped value keeps its
    source, except for a compaction above `full`. Where `full` is known, the compaction was not made
    within it, so it gives `full`, "full window", and compaction_point takes the buffer off. Where
    `full` is `guessed`, by window_for, a compaction above it proves the window is larger, so it
    keeps "transcript", capped at LONG_WINDOW instead. In the new mode (`new_mode`), a window the
    variable or a settings file sets is likewise capped at LONG_WINDOW and not at a `guessed` `full`:
    the developer or keel set it, and a guess is no evidence against it.
    `transcript` and `cwd` name the session's transcript and project, and None for either means
    nothing is read from it: the current directory is never guessed in its place.
    """
    cap = LONG_WINDOW if new_mode and guessed else full
    found = parse_window(os.environ.get("CLAUDE_CODE_AUTO_COMPACT_WINDOW"))
    if found:
        return min(max(found, MIN_COMPACT_WINDOW), cap), "CLAUDE_CODE_AUTO_COMPACT_WINDOW"
    for path, source in _settings_files(cwd):
        found = _settings_window(path, model)
        if found:
            return min(found, cap), source
    found = _compaction_window(transcript, session) if transcript else None
    if found:
        if guessed:
            return min(found, LONG_WINDOW), "transcript"
        return (found, "transcript") if found <= full else (full, "full window")
    if full >= LONG_WINDOW:
        return DEFAULT_COMPACT_WINDOW, "default"
    return full, "full window"


def compaction_point(window, source):
    """The token count at which Claude Code compacts, for compact_window's (window, source).

    The window less COMPACT_BUFFER, except a "transcript" window: a recorded compaction's preTokens
    is already the point. A window of COMPACT_BUFFER or less is returned as it is, so the point is
    never zero or below, against which no session would ever be warned.
    """
    if source == "transcript" or window <= COMPACT_BUFFER:
        return window
    return window - COMPACT_BUFFER


def _text_of(content):
    if isinstance(content, str):
        return content
    if isinstance(content, list):
        return " ".join(
            b.get("text", "") for b in content
            if isinstance(b, dict) and b.get("type") == "text"
        )
    return ""


def _collect(path):
    """What a mechanical handoff can know without asking the model anything."""
    prompts, files, last_reply = [], [], ""
    for d in _entries(path):
        if d.get("isSidechain"):
            continue
        msg = d.get("message")
        if not isinstance(msg, dict):
            continue
        if d.get("type") == "user":
            text = _text_of(msg.get("content")).strip()
            # A tool result arrives as a user entry with no text of its own. It is not a prompt.
            if text and not text.startswith("<"):
                prompts.append(text)
        elif d.get("type") == "assistant":
            content = msg.get("content")
            text = _text_of(content).strip()
            if text:
                last_reply = text
            if isinstance(content, list):
                for b in content:
                    if not isinstance(b, dict) or b.get("type") != "tool_use":
                        continue
                    if b.get("name") in ("Edit", "Write", "NotebookEdit"):
                        fp = (b.get("input") or {}).get("file_path")
                        if fp and fp not in files:
                            files.append(fp)
    return prompts, files, last_reply


def _trim(s, n):
    s = " ".join(s.split())
    return s if len(s) <= n else s[: n - 1] + "…"


def render_handoff(path, session_id, tokens, window):
    """The facts a resumed session needs, and nothing it can rederive cheaply.

    Deliberately short. A handoff that reproduces the conversation costs the next session the
    context this one just ran out of, which defeats the purpose of stopping.
    """
    prompts, files, last_reply = _collect(path)
    pct = round(100.0 * tokens / window, 1) if window else 0.0
    out = [
        "# Session handoff",
        "",
        "Written mechanically by the keel context watchdog. It records what can be read from",
        "the transcript. Anything that needed judgement, the state of the work and what comes next,",
        "is added by whoever was in the session.",
        "",
        "| | |",
        "|---|---|",
        "| Session | `%s` |" % (session_id or "unknown"),
        "| Context at handoff | %s of %s tokens, %s%% of the point where the session compacts |"
        % (f"{tokens:,}", f"{window:,}", pct),
        "",
        "## What was asked",
        "",
    ]
    for p in prompts[-5:]:
        out.append("- %s" % _trim(p, 300))
    if not prompts:
        out.append("- Nothing recorded.")
    out += ["", "## Files this session wrote", ""]
    if files:
        out += ["- `%s`" % f for f in files[-30:]]
    else:
        out.append("- None.")
    out += [
        "",
        "## Where it got to",
        "",
        _trim(last_reply, 1200) or "Nothing recorded.",
        "",
        "## Still to do",
        "",
        "TO BE COMPLETED BEFORE STOPPING. State what is unfinished, what the next step is, and any",
        "decision taken that is not yet written down anywhere else. Without this the next session",
        "re-derives it, which costs more than the pause saved.",
        "",
        "## Before this file is discarded",
        "",
        "This file is git-ignored session state, and it is stale the moment work resumes. Anything in",
        "it that outlives the session moves to its real home first: a decision to an ADR under",
        "`decisions/` in the docs root, anything else to the artifact it belongs to. What is left",
        "only here is lost.",
        "",
    ]
    return "\n".join(out) + "\n"


# ---------------------------------------------------------------- the hook

WARN_PCT = 70
STOP_PCT = 85

# Writing the handoff needs to read a little and write a little. Denying these at the stop threshold
# would leave the session unable to do the one thing it is being told to do, which is a deadlock
# dressed as a safety feature.
ALWAYS_ALLOWED = {"Write", "Edit", "NotebookEdit", "Read", "TodoWrite", "TaskUpdate", "TaskCreate"}

# Re-measuring on every single tool call would parse the transcript dozens of times a minute for a
# number that moves slowly. Twenty seconds is short enough that the stop lands within one exchange.
CACHE_SECONDS = 20


def _private_dir(d):
    """d, made if missing, when it is a real directory this user owns at mode 0700; else None.

    The euid in the TMPDIR name is predictable, so another local user can make that name first, as
    a directory of their own or a symlink to one, and wait for this hook to write through it (audit
    W-08). lstat does not follow a symlink, so a planted one fails the type check. Looser bits are
    refused, not tightened: anything planted while the directory was loose would stay after a chmod.
    This assumes the parent is sticky, as /tmp is, or private, so nobody can swap the directory.
    """
    try:
        os.makedirs(d, mode=0o700, exist_ok=True)
        st = os.lstat(d)
        if not stat.S_ISDIR(st.st_mode) or st.st_uid != os.geteuid():
            return None
        return d if stat.S_IMODE(st.st_mode) == 0o700 else None
    except OSError:
        return None


def _state_dir():
    """The per-user state directory, else the XDG cache fallback, else None.

    With no state there is no stop marker, and PreCompact renders over the session's own handoff,
    so a directory that fails the check falls back to a second private one, not to no state. An
    empty TMPDIR or XDG_CACHE_HOME counts as unset. With no HOME, `~` is the user database's home;
    a fallback still not absolute (a uid with no entry) names no fixed place and is skipped.
    """
    tmp = os.path.join(os.environ.get("TMPDIR") or "/tmp", "keel-context-watch-%d" % os.geteuid())
    cache = os.environ.get("XDG_CACHE_HOME") or os.path.join(os.path.expanduser("~"), ".cache")
    fallback = os.path.join(cache, "keel-context-watch")
    return _private_dir(tmp) or (os.path.isabs(fallback) and _private_dir(fallback)) or None


def _profile(cwd):
    try:
        with open(os.path.join(cwd or ".", ".keel", "profile.json"), encoding="utf-8") as fh:
            return json.load(fh)
    except (OSError, ValueError):
        return {}


def _thresholds(profile):
    gates = profile.get("gates") or {}

    def pick(env, key, default):
        v = os.environ.get(env, "").strip()
        if v.isdigit():
            return int(v)
        v = gates.get(key)
        return v if isinstance(v, int) else default

    return pick("KEEL_CONTEXT_WARN", "context_warn_pct", WARN_PCT), \
        pick("KEEL_CONTEXT_STOP", "context_stop_pct", STOP_PCT)


def _read_window(path):
    """The full window remembered in `path`, or None when it holds no positive integer."""
    try:
        with open(path, encoding="utf-8") as fh:
            found = _positive_int(fh.read().strip())
    except (OSError, ValueError):
        return None
    return min(found, LONG_WINDOW) if found else None


def _cached_measure(path, session_id, configured=None, cwd=None, event_window=None, new_mode=False):
    """(tokens, window, pct), from a recent cache where one exists.

    The window is the point where compaction fires, compaction_point of compact_window's answer,
    worked out only on a cache miss so an ordinary turn reads nothing new. KEEL_CONTEXT_WINDOW,
    where set, is the window as it stands.

    The full window is `event_window`, the event's context_window_size, where that is a positive
    int, bounded by LONG_WINDOW. It is remembered in the session's `window` state file, so an event
    carrying none uses the last one reported; with neither, window_for gives it. An event window
    that differs from the remembered one is measured afresh, so a cached window from before it is
    not used.

    `new_mode` is the session's compaction mode being new, passed to compact_window. A session's mode
    is fixed, so a cached window is always one worked out in its own mode.
    """
    # _state_path keeps a session id from naming a file outside the state directory.
    cache = _state_path(session_id, "measure")
    remember = _state_path(session_id, "window")
    full = None
    if isinstance(event_window, int) and not isinstance(event_window, bool) and event_window > 0:
        full = min(event_window, LONG_WINDOW)
    fresh = bool(full and remember and full != _read_window(remember))
    if fresh:
        try:
            with open(remember, "w", encoding="utf-8") as fh:
                fh.write("%d" % full)
        except OSError:
            pass
    now = int(time.time())
    if cache and not fresh and os.path.exists(cache):
        try:
            with open(cache, encoding="utf-8") as fh:
                ts, tok, win = (int(x) for x in fh.read().split())
            if now - ts < CACHE_SECONDS:
                return tok, win, (int(100 * tok / win) if win else 0)
        except (OSError, ValueError):
            pass
    tokens, model = _measure_parts(path)
    if full is None and remember:
        full = _read_window(remember)
    window = window_for(model, observed=tokens, configured=configured)
    if _env_window() is None:
        window = compaction_point(*compact_window(full or window, path, cwd, session_id, model,
                                                  guessed=not full, new_mode=new_mode))
    if cache:
        try:
            with open(cache, "w", encoding="utf-8") as fh:
                fh.write("%d %d %d" % (now, tokens, window))
        except OSError:
            pass
    return tokens, window, (int(100 * tokens / window) if window else 0)


def find_plan(transcript, cwd):
    """(plan_path, next_line) for the plan the session last ran `keel plan` on, or None.

    The plan is the `.md` path of the last main-thread Bash call running `keel plan <subcommand>
    <path>`, kept only when it resolves to a regular file under the project's real path, so a path or
    symlink leading out of the project names nothing, and named relative to that path. A relative
    path that is not plain text (_printable) names nothing, so a file name cannot carry instructions
    into the texts that print it. Lines are checked for the text before they are parsed, as
    _compaction_window does. `next_line` is the `next:` line of
    `keel plan status`, or None when that cannot run, reads no step, or exceeds 5 seconds. A plan
    with no step open is finished, and is None.
    """
    found = None
    try:
        with open(transcript, "rb") as fh:
            for raw in fh:
                if b"keel plan" not in raw:
                    continue
                try:
                    d = json.loads(raw.decode("utf-8", "replace"))
                except (ValueError, RecursionError):
                    continue
                if not isinstance(d, dict) or d.get("isSidechain") is True:
                    continue
                msg = d.get("message")
                content = msg.get("content") if isinstance(msg, dict) else None
                if not isinstance(content, list):
                    continue
                for item in content:
                    if not isinstance(item, dict) or item.get("type") != "tool_use" \
                            or item.get("name") != "Bash":
                        continue
                    inp = item.get("input")
                    command = inp.get("command") if isinstance(inp, dict) else None
                    if not isinstance(command, str):
                        continue
                    try:
                        lex = shlex.shlex(command, posix=True, punctuation_chars=True)
                        lex.whitespace_split = True
                        words = list(lex)
                    except ValueError:  # an unbalanced quote
                        continue
                    for i in range(len(words) - 3):
                        if os.path.basename(words[i]) == "keel" and words[i + 1] == "plan" \
                                and words[i + 3].endswith(".md"):
                            found = words[i + 3]
    except OSError:
        return None
    if not found:
        return None
    path = os.path.join(cwd, found)
    real = os.path.realpath(path)
    if not real.startswith(os.path.realpath(cwd) + os.sep) or not os.path.isfile(real):
        return None
    rel = os.path.relpath(real, os.path.realpath(cwd))
    if not _printable(rel):
        return None
    keel = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "bin", "keel")
    next_line = None
    try:
        out = subprocess.run([keel, "plan", "status", real], cwd=cwd, stdin=subprocess.DEVNULL,
                             stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                             universal_newlines=True, timeout=5).stdout
    except (OSError, subprocess.SubprocessError, ValueError):
        out = ""
    for line in out.splitlines():
        if line.startswith("next: "):
            next_line = line
            break
    if next_line == "next: none":
        return None
    if next_line is not None and not re.fullmatch(r"next: [0-9]+[a-z]*\.[0-9]+", next_line):
        next_line = None  # not a step id, so text a plan or a fake keel could carry
    return rel, next_line


_PLAIN = frozenset("ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789._/+@-")


def _printable(path):
    """Whether a plan path may be printed into the session: letters, digits and `._/+@-` only,
    so no space, newline, quote, backtick or `$(`, and a name cannot spell a sentence; at most 200
    characters, and no leading `-` that `keel plan status` would read as an option."""
    return 0 < len(path) <= 200 and set(path) <= _PLAIN and not path.startswith("-")


def _summary_text(plan):
    """What the compaction summary is told to keep, under the 10000 characters FR-09 allows: the
    path and the next line are cut to 2000 characters each, and the fixed text is short."""
    lines = ["Keel's instructions for this summary. Keep, in the summary:"]
    if plan:
        path, next_line = plan[0][:2000], plan[1][:2000]
        lines.append(
            "- The plan being run, %s, and its place, `%s`. After compaction, "
            "`keel plan status %s` gives the place again." % (path, next_line, shlex.quote(path)))
    lines.append("- Each decision made in this session and not yet written to an ADR or another "
                 "artifact, with its reason.")
    lines.append("- The files being changed, and what is left to do in each.")
    return "\n".join(lines)


def _resume_text(path):
    return ("Context was compacted during a run of the plan %s. The plan file holds its place: run "
            "`keel plan status %s` and resume from its `next:` line." % (path, shlex.quote(path)))


def _emit(payload):
    print(json.dumps(payload))


def hook():
    """Read one hook event on stdin and answer it.

    Silent below the warn threshold, and that is the whole cost argument. An ordinary session pays
    nothing: no output means nothing enters the conversation and nothing is invalidated. What the
    hook does emit is appended after everything cached, so it never disturbs the prompt prefix. See
    docs/05.
    """
    try:
        ev = json.load(sys.stdin)
    except ValueError:
        return 0
    if os.environ.get("KEEL_CONTEXT_WATCH", "").lower() in ("off", "0", "false"):
        return 0

    # A subagent is left alone, and before any state is written, so its calls leave no stop marker
    # or measurement behind under its coordinator's session id. Its context is its own and is
    # discarded when it returns, and no field on its event is known to name its own transcript, so
    # the transcript_path it carries measures its coordinator, not it. It is told apart as
    # hooks/review-guard's header records, under "WHO IT TOUCHES": a non-empty agent_type and a
    # non-empty agent_id together, since a main session started with `--agent` carries agent_type
    # alone and stays held to the stop.
    agent_type, agent_id = ev.get("agent_type"), ev.get("agent_id")
    if isinstance(agent_type, str) and agent_type and isinstance(agent_id, str) and agent_id:
        return 0

    event = ev.get("hook_event_name") or ""
    transcript = ev.get("transcript_path") or ""
    session = ev.get("session_id") or ""
    cwd = ev.get("cwd") or os.getcwd()
    if not transcript or not os.path.exists(transcript):
        return 0

    # PreToolUse never denies these, at any pct: Write, Edit and Read have to stay available so the
    # handoff instruction below is not a deadlock (see ALWAYS_ALLOWED). Checking that here, before
    # the profile is read or the transcript is measured, means the tools used on every turn skip both.
    # hooks/context-watch already shortcuts most of these calls in bash from a cached measurement;
    # this is what covers the rest, a stale or missing cache, without paying for either read.
    if event == "PreToolUse" and (ev.get("tool_name") or "") in ALWAYS_ALLOWED:
        return 0
    # SessionStart has work only after compaction; any other source decides no mode and runs no ps.
    if event == "SessionStart" and ev.get("source") != "compact":
        return 0

    profile = _profile(cwd)
    if (profile.get("gates") or {}).get("context_watch") is False:
        return 0
    # Deliberately not under docs_root. A handoff is session state, not project knowledge, and it is
    # stale the moment work resumes. Inside the docs tree it is a committed file that `git add -A`
    # sweeps into the next commit; beside the profile it is keel's own state, and git-ignored.
    handoff = os.path.join(cwd, ".keel", "handoff.md")
    warn_at, stop_at = _thresholds(profile)

    # A transcript that exists and does not parse must not take the same silent path as one that is
    # absent. Reporting 0 there is indistinguishable from a session using no context, so the
    # watchdog would go quiet exactly when it had stopped working. Say so, and skip.
    #
    # Below the two shortcuts above on purpose. Both exist so an ordinary turn never parses the
    # transcript at all, and moving this above them would pay for a full sniff on every Read, Edit
    # and Write in every repository, including ones that have the gate switched off.
    if transcript_kind(transcript) == "unsupported":
        sys.stderr.write(
            "keel context-watch: transcript format not recognised, watchdog inactive\n")
        return 0

    # Decided here, below the shortcuts above, so a Read never runs ps; and before measuring, since
    # the mode decides the window. The event's own cwd only: a guessed directory picks no marker.
    new_mode = _mode(session, ev.get("cwd") or None) == "new"

    if event == "SessionStart":
        # After compaction in the new mode, the plan run's place, which the summary may have lost,
        # comes back from the plan file: its additionalContext is added to the compacted context.
        # Above the measurement, since a transcript ending in a compact_boundary row measures 0.
        # A plan whose place cannot be read is left out, as at PreCompact. No handoff is named.
        plan = find_plan(transcript, cwd) if new_mode else None
        if plan and plan[1]:
            _emit({"hookSpecificOutput": {
                "hookEventName": "SessionStart",
                "additionalContext": _resume_text(plan[0]),
            }})
        return 0

    cw = ev.get("context_window")
    tokens, window, pct = _cached_measure(
        transcript, session, configured=(profile.get("gates") or {}).get("context_window"),
        cwd=ev.get("cwd") or None,
        event_window=cw.get("context_window_size") if isinstance(cw, dict) else None,
        new_mode=new_mode)
    if not tokens:
        return 0

    if event == "PreCompact" and new_mode:
        # The new mode writes no handoff: Claude Code's own summary carries the session, and
        # PreCompact's stdout reaches it (probe A3), so this tells it what to keep. A plan whose
        # place cannot be read is left out rather than named without one. The cached measurement
        # describes the context compaction is about to end, so it goes. No stop marker exists here.
        plan = find_plan(transcript, cwd)
        print(_summary_text(plan if plan and plan[1] else None))
        measure = _state_path(session, "measure")
        if measure:
            try:
                os.remove(measure)
            except OSError:
                pass
        return 0

    if event == "PreCompact":
        # The old mode. Compaction is the one moment the session's own memory is about to be
        # rewritten, so capture what is still readable first. Cheap, silent, and it costs nothing if
        # never used.
        #
        # A handoff written since the stop fired is the session's own, naming what comes next (for a
        # plan run, the plan file and its `next:` line), and the render would replace it with less.
        # It is kept. The marker then goes, so a later stop in the same session starts fresh: kept,
        # it would leave this handoff newer than it, releasing the next stop before any new handoff
        # and keeping this one, with its stale `next:`, through the next compaction.
        #
        # Newer than the marker is not enough on its own, because every session in the project
        # writes the same file: another session's handoff, written after this one's stop, would be
        # kept here as this session's. So the stop text asks for a `session: <id>` line, and only a
        # handoff carrying this session's is kept.
        stopped = _stop_marker(session, False)
        try:
            kept = bool(stopped) and os.path.getmtime(handoff) >= os.path.getmtime(stopped) \
                and _names_session(handoff, session)
        except OSError:
            kept = False
        if not kept:
            try:
                os.makedirs(os.path.dirname(handoff), exist_ok=True)
                with open(handoff, "w", encoding="utf-8") as fh:
                    fh.write(render_handoff(transcript, session, tokens, window))
            except OSError:
                pass
        # The cached measurement describes the context compaction is about to end, so it goes too
        # and the first event after compaction measures again.
        measure = _state_path(session, "measure")
        if measure:
            try:
                os.remove(measure)
            except OSError:
                pass
        if stopped:
            try:
                os.remove(stopped)
            except OSError:
                # A marker left behind, older than the kept handoff, would let that handoff release
                # the next stop. Touched to now it is newer, so the next stop blocks until a new
                # handoff is written, which is what removing it was for.
                try:
                    os.utime(stopped, None)
                except OSError:
                    # The line reaches only someone running this library directly:
                    # hooks/context-watch sends its stderr to /dev/null. Compaction still goes
                    # ahead: refusing it would cost more than a stale marker.
                    sys.stderr.write("keel context-watch: could not remove the stop marker %s\n"
                                     % stopped)
        # Nothing is emitted, deliberately. This announced the file with a systemMessage until
        # 2026-09-05, and the harness discards a PreCompact hook's systemMessage and continue fields
        # outright, so the announcement was written, serialised and thrown away every time. The test
        # that covered it asserted the string was on this hook's own stdout, which is keel agreeing
        # with itself: exactly the fault that hid the same class of defect in hooks/done-guard.
        # Verified against code.claude.com/docs/en/hooks on 2026-09-05.
        #
        # The next session finds the handoff through hooks/session-start, which already runs on
        # compact and whose additionalContext genuinely reaches the model.
        return 0

    if new_mode and event in ("UserPromptSubmit", "PreToolUse"):
        # The new mode never stops and never decides: Claude Code compacts at the window keel set,
        # so a session is told once per compaction cycle, as additionalContext on a prompt or a tool
        # call, to move what matters out of its context. The `warned` state file holds the cycle and
        # goes when a measurement falls below the threshold, as it does after compaction. Above the
        # stop marker, so a session never stopped leaves none for PreCompact to read. A state file
        # that cannot be written or read as one warns again, rather than never.
        warned = _state_path(session, "warned")
        if pct < warn_at:
            if warned:
                try:
                    os.remove(warned)
                except OSError:
                    pass
            return 0
        if warned and os.path.isfile(warned):
            return 0
        if warned:
            try:
                with open(warned, "w", encoding="utf-8") as fh:
                    fh.write("warned\n")
            except OSError:
                pass
        _emit({"hookSpecificOutput": {
            "hookEventName": event,
            "additionalContext": _move_text(pct, tokens, window),
        }})
        return 0

    stopped = _stop_marker(session, pct >= stop_at)

    if event == "UserPromptSubmit":
        if pct >= stop_at:
            _emit({"hookSpecificOutput": {
                "hookEventName": "UserPromptSubmit",
                "additionalContext": _stop_text(pct, tokens, window, os.path.relpath(handoff, cwd),
                                            session),
            }})
        elif pct >= warn_at:
            _emit({"hookSpecificOutput": {
                "hookEventName": "UserPromptSubmit",
                "additionalContext": _warn_text(pct, stop_at, os.path.relpath(handoff, cwd)),
            }})
        return 0

    if event == "PreToolUse":
        if pct < stop_at:
            return 0
        # tool_name is not re-checked against ALWAYS_ALLOWED here: it already returned above, before
        # the profile and the transcript were touched, for every tool that set can ever reach.
        # Once the handoff has been refreshed since the stop fired, the session has done what it was
        # asked and is let go. Without this the stop is a wall rather than a pause, and a wall is
        # what makes people set KEEL_CONTEXT_WATCH=off permanently.
        if stopped and os.path.exists(handoff):
            try:
                if os.path.getmtime(handoff) >= os.path.getmtime(stopped):
                    return 0
            except OSError:
                pass
        _emit({"hookSpecificOutput": {
            "hookEventName": "PreToolUse",
            "permissionDecision": "deny",
            "permissionDecisionReason": _stop_text(pct, tokens, window,
                                                   os.path.relpath(handoff, cwd), session),
        }})
        return 0

    return 0


def _state_path(session, suffix):
    """Path of this session's state file with the given suffix, or None without a state directory.

    The session id comes from the hook event and is joined into a path, so an id holding a path
    separator, `..` or a NUL could name a file outside the state directory, which PreCompact would
    then remove. Such an id is read as `nosession`, the name an empty one already gets.
    hooks/context-watch applies the same rule to the cached measurement it reads in bash.
    """
    d = _state_dir()
    if not d:
        return None
    if not session or any(bad in session for bad in ("/", "\\", "..", "\0")):
        session = "nosession"
    return os.path.join(d, "%s.%s" % (session, suffix))


def _names_session(handoff, session):
    """Whether the handoff carries this session's `session: <id>` line.

    The line is written by a model copying the stop text, which shows it in backticks, so a leading
    `-` or `*`, surrounding backticks, a capital S and a missing space after the colon are all read
    as the line. Rejecting them would silently replace the session's own handoff with the render.
    The id is compared whole, so `s-1` does not claim the handoff of `s-10`.

    A session with no id has no line to ask for, so for it any handoff counts, which leaves the
    rule from before the line existed: newer than the marker is enough.
    """
    if not session:
        return True
    with open(handoff, encoding="utf-8", errors="replace") as fh:
        for line in fh:
            s = line.strip()
            if s[:1] in ("-", "*"):
                s = s[1:].lstrip()
            s = s.strip("`")
            if s[:8].lower() == "session:" and s[8:].strip() == session:
                return True
    return False


def _stop_marker(session, active):
    """Path of the marker recording when the stop first fired, or None."""
    p = _state_path(session, "stop")
    if not p:
        return None
    if active and not os.path.exists(p):
        try:
            with open(p, "w", encoding="utf-8") as fh:
                fh.write("stop\n")
        except OSError:
            return None
    return p if os.path.exists(p) else None


def marker_path(cwd):
    """The enable marker's path for the project at `cwd`, or None.

    `$XDG_STATE_HOME/keel/auto-compact/<key>` where XDG_STATE_HOME is absolute, else under
    `$HOME/.local/state`; the key is the project's real path with every `/` as `_`, so a project
    reached through a symlink reads the marker its real path was given (ADR-0019). HOME is read and
    not `~`: with HOME unset `~` is the user database's home, and a relative path names no fixed
    place, so with neither absolute there is no marker.
    """
    if not cwd:
        return None
    base = os.environ.get("XDG_STATE_HOME") or ""
    if not os.path.isabs(base):
        home = os.environ.get("HOME") or ""
        if not os.path.isabs(home):
            return None
        base = os.path.join(home, ".local", "state")
    key = os.path.realpath(cwd).replace("/", "_")
    return os.path.join(base, "keel", "auto-compact", key)


def read_marker(cwd):
    """(epoch, version) from the project's enable marker, `<epoch> <claude version>`, or None.

    None for a marker absent, unreadable, not a regular file or not those two fields with an
    ASCII-digit epoch. Only a regular file is opened, so a FIFO at the path cannot stall the hook.
    """
    path = marker_path(cwd)
    if not path or not os.path.isfile(path):
        return None
    try:
        with open(path, encoding="utf-8") as fh:
            fields = fh.read().split()
        if len(fields) != 2 or not (fields[0].isascii() and fields[0].isdigit()):
            return None
        return int(fields[0]), fields[1]
    except (OSError, ValueError):  # ValueError: undecodable, or more digits than int() converts
        return None


def _process_start(pid):
    """The start of process `pid` in epoch seconds, or None.

    `ps -o lstart=` prints it as `Mon Dec 14 17:33:18 2026` in local time; LC_ALL=C keeps the day
    and month names in that form whatever the person's locale. A pid that is not digits is refused
    before anything runs, and ps's own errors are discarded, since the watchdog fails silently. A ps
    that has not answered in 2 seconds is given up on, so it cannot hold up the hook.
    """
    if not (isinstance(pid, str) and pid.isascii() and pid.isdigit()):
        return None
    try:
        out = subprocess.run(["ps", "-o", "lstart=", "-p", pid], stdout=subprocess.PIPE,
                             stderr=subprocess.DEVNULL, env=dict(os.environ, LC_ALL="C"),
                             check=True, timeout=2).stdout.decode("ascii", "replace")
        return int(time.mktime(time.strptime(out.strip(), "%a %b %d %H:%M:%S %Y")))
    except (OSError, subprocess.SubprocessError, ValueError, OverflowError):
        return None


def _mode(session, cwd):
    """"new" or "old": the session's compaction mode (ADR-0019, Amended).

    New when the project's enable marker was written strictly before the Claude Code process named
    by CLAUDE_PID started, and KEEL_CONTEXT_HANDOFF is not `on`. Old otherwise, including whenever
    any of these cannot be read: old keeps the stop, the safe direction. A process started before
    the marker may hold the 1M window it switched to when the window was written, so it keeps the
    stop; both are whole seconds, so a marker in the start's own second counts as after it.

    Decided once and kept in the session's `mode` state file, since a session's real window is fixed
    when its process starts. With no session id, or one _state_path does not name a file for, there
    is no file of its own, so nothing is stored and it is decided each time.
    """
    if os.environ.get("KEEL_CONTEXT_HANDOFF") == "on":
        return "old"
    state = _state_path(session, "mode") if session else None
    if state and os.path.basename(state) != "%s.mode" % session:
        state = None
    if state:
        try:
            with open(state, encoding="utf-8") as fh:
                stored = fh.read().strip()
            if stored in ("new", "old"):
                return stored
        except (OSError, ValueError):
            pass
    marker = read_marker(cwd)
    start = _process_start(os.environ.get("CLAUDE_PID")) if marker else None
    mode = "new" if marker and start is not None and marker[0] < start else "old"
    if state:
        try:
            with open(state, "w", encoding="utf-8") as fh:
                fh.write(mode)
        except OSError:
            pass
    return mode


# The least Claude Code version that reads autoCompactWindow from a settings file (ADR-0019).
ENABLE_VERSION = (2, 1, 329)
# The window the enable command writes, below the 400K an unconfigured 1M session compacts at.
ENABLE_WINDOW = 300_000


def _version_at_least(version, least):
    """True when `version` is dot-separated ASCII digits, compared as numbers, at least `least`."""
    parts = (version or "").split(".")
    if not all(p.isascii() and p.isdigit() for p in parts):
        return False
    return tuple(int(p) for p in parts) >= least


def _umask():
    """The process umask. os.umask only sets it, so it is set and put straight back."""
    mask = os.umask(0)
    os.umask(mask)
    return mask


def _write_marker(marker, version):
    """True when the enable marker is there: written now as `<now> <version>`, or already present,
    which is kept as it is so its epoch does not move. It is written to a temporary file beside it
    and linked into place, so no failure leaves a partial marker; a link does not replace an entry,
    a dangling symlink included, at the path."""
    try:
        os.makedirs(os.path.dirname(marker), exist_ok=True)
        fd, tmp = tempfile.mkstemp(dir=os.path.dirname(marker), prefix=".marker.")
    except OSError:
        return False
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as fh:
            fh.write("%d %s\n" % (int(time.time()), version))
        os.chmod(tmp, 0o644 & ~_umask())
        os.link(tmp, marker)
        return True
    except FileExistsError:
        return True
    except OSError:
        return False
    finally:
        try:
            os.unlink(tmp)
        except OSError:
            pass


def enable(project, version):
    """`wrote`, `kept <source>` or `refused <reason>`: the enable command's one line.

    Below ENABLE_VERSION, or with no version, nothing is written: `refused version`. Where the
    developer has a window, CLAUDE_CODE_AUTO_COMPACT_WINDOW that parse_window reads, or a settings
    file compact_window reads holding an autoCompactWindow or a modelSettings entry parse_setting
    reads, no settings file is touched: `kept <source>`. Otherwise ENABLE_WINDOW is added to the project's
    .claude/settings.local.json, keeping every other key and the file's mode (a new file takes
    the umask's), through a temporary file and a rename: `wrote`. A file or .claude that is a
    symlink (`symlink`), a file that is not a JSON object (`malformed`), or one that cannot be
    written (`unwritable`) is left byte-identical. Kept or written, the enable marker is then written; with no marker possible (`marker`), including an
    entry at its path read_marker cannot read, which would hold the old mode for good, nothing is,
    except that a marker that fails after the window is written leaves the window, which a second
    run reports as kept and writes the marker for.
    """
    if not _version_at_least(version, ENABLE_VERSION):
        return "refused version"
    marker = marker_path(project)
    if not marker or (os.path.lexists(marker) and read_marker(project) is None):
        return "refused marker"
    kept = None
    if parse_window(os.environ.get("CLAUDE_CODE_AUTO_COMPACT_WINDOW")):
        kept = "CLAUDE_CODE_AUTO_COMPACT_WINDOW"
    else:
        for path, source in _settings_files(project):
            if _settings_window(path) or _model_settings(_read_settings(path)):
                kept = source
                break
    if kept:
        return "kept %s" % kept if _write_marker(marker, version) else "refused marker"
    claude = os.path.join(project, ".claude")
    path = os.path.join(claude, "settings.local.json")
    if os.path.islink(claude) or os.path.islink(path):
        return "refused symlink"
    settings, mode = {}, None
    if os.path.lexists(path):
        settings = _read_settings(path)
        if settings is None:
            return "refused malformed"
        mode = stat.S_IMODE(os.stat(path).st_mode)
    try:
        os.makedirs(os.path.dirname(marker), exist_ok=True)
    except OSError:
        return "refused marker"
    try:
        if not os.path.isdir(claude):
            os.mkdir(claude)
        fd, tmp = tempfile.mkstemp(dir=claude, prefix=".settings.local.json.")
    except OSError:
        return "refused unwritable"
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as fh:
            json.dump(dict(settings, autoCompactWindow=ENABLE_WINDOW), fh, indent=2)
            fh.write("\n")
        os.chmod(tmp, 0o666 & ~_umask() if mode is None else mode)
        os.replace(tmp, path)
    except OSError:
        try:
            os.unlink(tmp)
        except OSError:
            pass
        return "refused unwritable"
    return "wrote" if _write_marker(marker, version) else "refused marker"


def _warn_text(pct, stop_at, handoff):
    return (
        "Context is at %d%% of the point where this session compacts. At %d%% keel will pause the "
        "session.\n"
        "Prefer finishing the current step over starting a new one, and delegate wide reading to a "
        "subagent so its tokens land in a context that is discarded rather than this one.\n"
        "Nothing is required yet. The handoff, when it is needed, goes to %s."
        % (pct, stop_at, handoff)
    )


def _move_text(pct, tokens, point):
    return (
        "Context is at %d%% (%s of %s tokens, the point where this session compacts). Before "
        "compaction, move each decision taken in this session to an ADR under decisions/ and "
        "everything else worth keeping to the artifact it belongs to, so nothing that matters "
        "lives only in this context when it is summarised."
        % (pct, f"{tokens:,}", f"{point:,}")
    )


def _stop_text(pct, tokens, window, handoff, session):
    # A session with no id has no line to ask for: _names_session keeps any newer handoff for it,
    # and a `session: ` line naming nothing would only confuse the model asked to write it.
    line = (", and a line reading\n"
            "     `session: %s`, which is how compaction knows the file is this session's.\n"
            % session) if session else ".\n"
    return (
        "PAUSE. Context is at %d%% (%s of %s tokens, the point where this session compacts), past\n"
        "the keel stop threshold.\n"
        "\n"
        "In an ordinary session, do these, in order, and nothing else:\n"
        "  1. Write or refresh %s: what is done, what is not, the next concrete step, any\n"
        "     decision taken that is not yet recorded anywhere else%s"
        "  2. Move anything durable out of it and into its real home, an ADR under the docs root or\n"
        "     the artifact it belongs to. That file is git-ignored and is thrown away once the work\n"
        "     resumes, so decisions left only in it are lost.\n"
        "  3. Tell the user to run /clear and resume by pointing at that file.\n"
        "  4. Stop.\n"
        "\n"
        "When coordinating a keel:execute-plan run, do steps 1 and 2 with the handoff naming the\n"
        "plan file and the `next:` line of `keel plan status <plan>`, and then carry on with the\n"
        "run rather than telling the user to /clear. Compaction is expected and safe there,\n"
        "because the plan file holds the place and compaction keeps a handoff written after this\n"
        "pause. After compaction the run resumes from `keel plan status <plan>`: the handoff's\n"
        "`next:` line records only where the run stood at this pause.\n"
        "\n"
        "Write, Edit and Read still work so you can do this. Other tools are refused until the\n"
        "handoff is written. In an ordinary session, continuing past here means the session is\n"
        "compacted mid-task and the reasoning that got you here is summarised away.\n"
        "\n"
        "If this is genuinely wrong, the user can set KEEL_CONTEXT_WATCH=off, or gates.context_watch\n"
        "to false in .keel/profile.json. Do not set either yourself: it is the user's call."
        % (pct, f"{tokens:,}", f"{window:,}", handoff, line)
    )


def main(argv):
    if len(argv) >= 2 and argv[1] == "hook":
        return hook()
    if len(argv) < 3:
        return 2
    cmd, path = argv[1], argv[2]
    if cmd == "mode":
        # `path` is a project; the session, where named, is the one whose mode is kept.
        print(_mode(argv[3] if len(argv) > 3 else "", path))
        return 0
    if cmd == "enable":
        # `path` is a project; the version is Claude Code's, as `claude --version` reports it.
        print(enable(path, argv[3] if len(argv) > 3 else ""))
        return 0
    if cmd == "compact-window":
        # For keel doctor: `path` is a project, not a transcript, and no session is named, so the
        # window is the one a 1M session would compact at before its own compactions are seen. The
        # line is `<window> <point> <source>`, the point where compaction fires within the window.
        found, source = compact_window(LONG_WINDOW, cwd=path)
        print("%d %d %s" % (found, compaction_point(found, source), source))
        # Then each per-model value it can read, which applies only to a session on that model.
        for file, source in _settings_files(path):
            for key, value in _model_settings(_read_settings(file)):
                print("model %s %d %s" % (key, value, source))
        return 0
    tokens, model = _measure_parts(path)
    # The project is passed, never guessed. These two commands are handed a transcript and nothing
    # else, and a transcript does not say which project it belongs to. Inferring it from the current
    # directory made the same transcript report two different windows depending on where the
    # operator stood: run from this repository, whose own profile sets 1000000, a 100k transcript
    # came back as 10% of 1M rather than 50% of 200k. The hook does not have this problem because
    # Claude Code hands it the session's own cwd.
    #
    # With no project named, the full window comes from the transcript alone. That is the
    # conservative answer and the one observation corrects upward, so the failure mode is an early
    # warning rather than a session that is never warned at all. The thresholds are taken of the
    # measurement window, as the hook's are: compaction_point of compact_window of the full window,
    # reading no project settings where no project is named.
    project = None
    if cmd == "measure" and len(argv) > 3:
        project = argv[3]
    elif cmd == "handoff" and len(argv) > 5:
        project = argv[5]
    configured = None
    if project:
        configured = (_profile(project).get("gates") or {}).get("context_window")
    window = window_for(model, observed=tokens, configured=configured)
    if _env_window() is None:
        window = compaction_point(*compact_window(window, path, cwd=project, model=model,
                                                  guessed=True))
    if cmd == "measure":
        pct = int(100 * tokens / window) if window else 0
        print("%d %d %d %s" % (tokens, window, pct, model or "unknown"))
        return 0
    if cmd == "handoff":
        if len(argv) < 4:
            return 2
        out_path, session_id = argv[3], (argv[4] if len(argv) > 4 else "")
        d = os.path.dirname(out_path)
        if d:
            os.makedirs(d, exist_ok=True)
        with open(out_path, "w", encoding="utf-8") as fh:
            fh.write(render_handoff(path, session_id, tokens, window))
        print(out_path)
        return 0
    return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv))
