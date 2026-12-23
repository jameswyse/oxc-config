---
"@jameswyse/oxc-config": minor
---

Update `eslint-plugin-react-you-might-not-need-an-effect` to 1.4.1. Projects with the `react` or `nextjs` profile may see new errors, and a few effects that 1.1.0 reported now pass. The effect rules now:

- treat values from `useContext` and React 19's `use(Context)` as props, and `useReducer` state as state
- recognise effect hooks from other packages, such as `useMount` and `useEffectOnce` from `react-use`
- follow helpers an effect calls synchronously, TypeScript-only syntax such as `as` and `!`, and effects whose dependency list is omitted or held in a variable
- report `&&` and `||` guards as well as `if` statements (`no-event-handler`)
- count `useState` calls to find a full reset, so a component that resets its only state when a prop changes gets `no-reset-all-state-on-prop-change` and its `key` suggestion instead of `no-adjust-state-on-prop-change`

The messages are reworded to name the value that changes. The plugin's [changelog](https://github.com/nickjvandyke/eslint-plugin-react-you-might-not-need-an-effect/blob/v1.4.1/CHANGELOG.md) lists every change.

Two reports can mislead. `no-event-handler` reports a guarded write to a ref ([#96](https://github.com/nickjvandyke/eslint-plugin-react-you-might-not-need-an-effect/issues/96)), and `no-reset-all-state-on-prop-change` suggests a `key` for a component that also holds a ref, which a remount would reset ([#97](https://github.com/nickjvandyke/eslint-plugin-react-you-might-not-need-an-effect/issues/97)).
