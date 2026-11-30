---
"@jameswyse/oxc-config": major
---

The test rules recognise [ubq](https://ubq.dev) (`ubqtest`). `test`, `describe`, hooks and `cleanup` imported from `ubqtest` count as tests, so `wyse/no-test-timeout-overrides` reports `test(name, { timeout }, fn)`, and `wyse/no-fixed-test-delay`, `wyse/no-optional-test-action`, `wyse/no-uncontrolled-test-clock` and `wyse/no-test-retries` check ubq tests. `wyse/test-file-suffixes` treats an import from `ubqtest` or a `ubqtest/*` entry point as a test context.

A function passed to a wrapper call in a test's or hook's callback position now counts as the test body, so `test(name, liveEffect(() => Effect.gen(...)))` is checked like `it.live(name, () => Effect.gen(...))` for every framework. `wyse/no-test-timeout-overrides` also resolves a test's options through variables and spreads for every framework, as well as reading them inline, so `const slow = { timeout: 30_000 }; test(name, slow, fn)` reports, and so do hook options, `vi.setConfig(config)` and `test.describe.configure(options)` held in a variable. In `wyse/no-uncontrolled-test-clock`, fake timers installed in an `afterEach` or `afterAll` now control only that hook instead of the whole file. Both can report existing Vitest, Jest and `node:test` tests that passed before.

ubq's own APIs are covered too:

- `wyse/no-vacuous-test-assertions`: `assert.equal`, `notEqual` and `deepEqual`, and `assert` given a truthy literal such as `assert(true)`.
- `wyse/no-edit-proof-assertions`: `assert(parse)`, `assert.notEqual(parse, undefined)` and `assert.match(parse, any.defined)` on an import, `assert.equal(typeof value, "function")` and `assert.match(value, any.function)`, and a namespace matched against an object of `any` patterns, such as `{ parse: any.function }`.
- `wyse/no-derived-test-expectation`: the expected argument of `assert.equal`, `deepEqual`, `match`, `matchOnly`, `contains`, `close` and `eventually`.
- `wyse/no-module-mocking`: `mockImport`, unless every mock in its list is `{}`.
- `wyse/no-stubbed-behavior`: `spy` with an implementation, `spy.results`, `spyOn` with an implementation and `stub`.
- `wyse/no-uncontrolled-test-clock`: `fakeClock` controls `Date`, `performance` and `node:perf_hooks`, and files importing `ubqtest/browser` pass like Playwright files.
- `wyse/no-recorder-polling`: `assert.eventually` over a ubq spy's `.calls` or a recorder collection.
