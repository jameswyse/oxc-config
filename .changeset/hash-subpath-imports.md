---
"@jameswyse/oxc-config": patch
---

`wyse/no-derived-test-expectation` resolves `#` subpath imports through the nearest `package.json` `imports` map before deciding whether a function comes from production code, so an expected value built with a helper from `#testing/*` mapped to `./testing/*` no longer warns, while one from `#src/*` mapped to `./src/*` still does. A `#` import the map doesn't resolve to a file in the package, such as a TypeScript `paths` alias or one mapped to a dependency, is classified by its name without the `#`.
