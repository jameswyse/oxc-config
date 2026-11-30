---
"@jameswyse/oxc-config": patch
---

`wyse/no-swallowed-errors` treats module resolution through `require.resolve`, `createRequire(...).resolve` or `import.meta.resolve` as a filesystem probe, so a `try` block that checks whether a package is installed and falls back when it isn't passes. A `try` block that also loads a module with `require` or `import()` is still reported, including one that contains a filesystem probe, because the catch would hide errors the module throws while it runs.
