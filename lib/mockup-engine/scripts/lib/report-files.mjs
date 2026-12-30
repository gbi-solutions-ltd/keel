/**
 * report-files.mjs: how a check writes its reports, so that a symbolic link planted in a mockup from
 * someone else never sends one to a file outside it. Used by the checks that write a report under
 * <mockup>/.mockup-engine, or a baseline: inventory.mjs, spill-check.mjs, quality-check.mjs,
 * visual-diff.mjs and, through outDirRefusal (lib/baseline-report.mjs), dom-oracle.mjs and
 * gate-sharded.sh; by signoff.mjs for its record; and by toolchain.mjs and vendor-library.mjs for
 * the folder each one fills. The logs of check-mockup.mjs have the same rule in lib/check-pass.mjs.
 */
import { existsSync, lstatSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

/**
 * The symbolic link nearest the mockup folder on the way down to path, path included, or null. The
 * mockup folder is known by its device and inode, so the two may be spelled differently (/tmp and
 * /private/tmp on macOS, or another letter case), and may itself be reached through a link. The
 * highest folder that is the mockup counts, so a link that points back at it is found too. A path
 * outside the mockup is the person's own choice, and is not looked at.
 */
export function plantedLink(path, mockupDir) {
  const id = (p) => {
    if (!existsSync(p)) return null;
    const { dev, ino } = statSync(p, { bigint: true });
    return `${dev}:${ino}`;
  };
  const root = id(mockupDir);
  let link = null;
  let found = null;
  for (let at = resolve(path); root && dirname(at) !== at; at = dirname(at)) {
    if (id(at) === root) found = link;
    if (lstatSync(at, { throwIfNoEntry: false })?.isSymbolicLink()) link = at;
  }
  return found;
}

/** Why no report may go to dir, or null: dir is, or is reached through, a link in the mockup. */
export function linkRefusal(dir, mockupDir) {
  const link = plantedLink(dir, mockupDir);
  return link && `${link} is a symbolic link: no report is written through it`;
}

/** Writes file afresh: what is at its path is removed, a link included, then wx fails rather than follow a new one. */
export function writeReport(file, data) {
  rmSync(file, { force: true });
  writeFileSync(file, data, { flag: 'wx' });
}
