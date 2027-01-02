# Writing good tests

Read this when writing or changing any test. Adapted from superpowers'
`test-driven-development/writing-good-tests.md`. Two more pages, each only when its case comes up:

- [proving-tests.md](proving-tests.md): two names for the change both cover a case, a case passed on
  its first run, or you are testing code that already works.
- [database-tests.md](database-tests.md): the behaviour reads or writes a database.

## The one rule that catches most bad tests

**Name the production change that would make this test fail, before you write it.**

If you cannot name one, the test asserts nothing. It will be green forever, it will survive every
refactor, and it will give false confidence to everyone who sees the coverage number.

Applied to a real case: a test that asserts `mockRepository.save` was called once tells you the
mock was called. Delete the entire repository implementation and the test still passes. The
production change that should break it, saving the wrong data, does not.

## Assert on behaviour, never on a mock

| Bad | Why | Instead |
|---|---|---|
| `expect(mock.save).toHaveBeenCalledWith(x)` | Tests your wiring, not the outcome | Assert the stored row, or the returned value |
| `expect(spy).toHaveBeenCalledTimes(3)` | Passes if the code does the wrong thing three times | Assert the observable result of retrying |
| `expect(service.internalState).toBe(y)` | Couples the test to internals; blocks refactoring | Assert what a caller can see |

Mocks are for boundaries you cannot cross in a test: a payment provider, an SMTP server, the
clock. Not for your own database, your own service, or your own pure function.

If mocking is unavoidable, understand what you are replacing first. A mock that returns a shape
the real dependency never returns produces a test that passes and a system that breaks.

## One behaviour per test

A test name containing "and" is usually two tests. The cost of one test per behaviour is a
longer file; the benefit is that a failure names the broken behaviour rather than a region.

```
validates email                        good
rejects an email with no @             good
validates email and domain and length  three tests
```

## Names state the behaviour, not the method

```
test('returns 400 when the currency is absent')     good
test('submitPayout')                                names the method, says nothing
test('test payout 2')                               says nothing at all
```

A good name means a failure report is readable without opening the file.

## Test the edges, because that is where the bugs are

For any input: empty, absent, zero, negative, the maximum, one past the maximum, the wrong type,
and duplicate. For anything with money or currency, add: a different currency, a rounding
boundary, and the same request twice.

The happy path is the case least likely to be broken and the one most likely to be the only test.

## Test the rules that hold everywhere

A project often has rules every change must follow: an audit entry for each write, an event for
each state change, a permission check on each route. Give each one that applies to your change its
own case. They are easy to get right in the code and forget in the tests, and then the next change
breaks them with the suite green.

## Keep test-only code out of production

A method that exists so a test can reach inside is a design problem the test has surfaced.
Options, in order of preference: assert on the public outcome instead, inject the dependency so
the test can supply its own, or extract the logic into something directly testable.

Adding `resetForTesting()` to a production class is the option of last resort, and it should be
uncomfortable enough to make you reconsider the design.

## When the test is hard to write

A test that is hard to write is telling you something about the code. Listen to it before
fighting it.

| Symptom | What it means | Fix |
|---|---|---|
| Do not know how to test it | The desired API is not decided | Write the assertion first, then the API you wish existed |
| The test is complicated | The interface is complicated | Simplify the interface, not the test |
| Must mock five things | Too coupled | Inject dependencies, or split the unit |
| Setup is enormous | The unit does too much | Extract helpers; if still huge, the design is wrong |
| Cannot test without a database | Logic and I/O are tangled | Separate the decision from the effect |

## Tests must be deterministic

A flaky test is worse than no test: it trains everyone to re-run rather than investigate.

- No dependence on wall-clock time. Inject the clock.
- No dependence on test order. Each test sets up and tears down its own state.
- No `sleep`. Poll for the condition, with a timeout.
- No shared mutable fixtures between tests.
- No dependence on a real network.

If a test fails once in twenty runs, it is broken. Fix it or delete it; leaving it is the worst
of the three.

## Pristine output

A passing suite should print nothing except its results. Expected errors that log noise train
people to ignore logs, and hide the unexpected error that appears next month.

If a test deliberately triggers an error path, assert on the error and suppress the log for that
test.
