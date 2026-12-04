---
title: React 19 API Changes
impact: MEDIUM
impactDescription: cleaner component definitions and context usage
tags: react19, refs, context, hooks
---

## React 19 API Changes

> **⚠️ React 19+ only.** Skip this if you're on React 18 or earlier.

In React 19, pass `ref` as a regular prop (no `forwardRef` wrapper needed). Type it to the actual forwarded element or imperative handle, as [TableToolbarChoice](../../../../packages/ui/src/components/table-toolbar/table-toolbar-choice.tsx) does with `Ref<HTMLButtonElement>`. Prefer `use(Context)` for new code; `useContext()` still works.

**Incorrect (forwardRef in React 19):**

```tsx
const ComposerInput = forwardRef<TextInput, Props>((props, ref) => {
  return <TextInput ref={ref} {...props} />
})
```

**Correct (ref as a regular prop):**

```tsx
function ComposerInput({ ref, ...props }: Props & { ref?: React.Ref<TextInput> }) {
  return <TextInput ref={ref} {...props} />
}
```

**Still supported (useContext):**

```tsx
const value = useContext(MyContext)
```

**Preferred for new React 19 code (use):**

```tsx
const value = use(MyContext)
```

`use()` can also be called conditionally, unlike `useContext()`, but must still be called from a component or Hook. See [React’s ref-as-a-prop example](https://react.dev/reference/react/useImperativeHandle) and [context reading caveats](https://react.dev/reference/react/use#reading-context-with-use).
