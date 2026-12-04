---
"@jameswyse/oxc-config": minor
---

New `oracles` profile for [TanStack Oracles](https://github.com/TanStack/oracles). It turns off `wyse/no-comments` in oracle files, so their law block comments pass, and adds them to the test scope. Pass `true` to use the Oracles ESLint plugin's definition of an oracle file, any `.ts`, `.tsx`, `.js`, `.jsx` or `.mjs` file whose name contains `oracle`, or pass globs for your own.
