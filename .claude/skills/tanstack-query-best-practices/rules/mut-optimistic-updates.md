# mut-optimistic-updates: Implement Optimistic Updates for Responsive UI

## Priority: HIGH

## Explanation

Optimistic updates immediately reflect changes in the UI before the server confirms them, creating a snappy user experience. Implement them for user-initiated mutations where the expected outcome is predictable.

## Bad Example

```tsx
// No optimistic update - UI waits for server response
const mutation = useMutation({
  mutationFn: toggleTodoComplete,
  onSuccess: () => {
    queryClient.invalidateQueries({ queryKey: ['todos'] })
  },
})

// User clicks checkbox, waits 200-500ms for visual feedback
```

## Example: Cache Snapshot With a Single Writer

A cache updater must handle `undefined` even on TanStack Query v5.101.2: the key may not have loaded or may have been evicted. Return `undefined` to leave missing data alone rather than inventing an empty list. The snapshot examples only patch an already-loaded list and assume nothing else updates it while the mutation is pending. Use the submitted value for the optimistic update and the server write instead of toggling whichever value happens to be in the cache. A full rollback can erase a newer server result or another optimistic change, even when that change touched a different row. For concurrent writes, render [pending changes](network-mode.md#good-example-mutation-offline-queue) alongside confirmed data, or design each cache patch and its inverse so it cannot undo another write.

```tsx
const mutation = useMutation({
  mutationFn: ({ id, completed }: { id: Todo['id']; completed: boolean }) =>
    api.setTodoCompleted(id, completed),
  onMutate: async ({ id, completed }) => {
    // 1. Cancel outgoing refetches to prevent overwriting optimistic update
    await queryClient.cancelQueries({ queryKey: ['todos'] })

    // 2. Snapshot previous value for potential rollback
    const previousTodos = queryClient.getQueryData<Todo[]>(['todos'])

    // 3. Optimistically update the cache
    queryClient.setQueryData<Todo[]>(['todos'], (old) =>
      old?.map((todo) =>
        todo.id === id ? { ...todo, completed } : todo
      )
    )

    // 4. Return context for rollback
    return { previousTodos }
  },
  onError: (error, variables, context) => {
    // Rollback on error
    queryClient.setQueryData(['todos'], context?.previousTodos)
  },
  onSettled: () => queryClient.invalidateQueries({ queryKey: ['todos'] }),
})
```

## Good Example: Via UI Variables (Simpler)

```tsx
function TodoItem({ todo }: { todo: Todo }) {
  const mutation = useMutation({
    mutationFn: ({ id, completed }: { id: Todo['id']; completed: boolean }) =>
      api.setTodoCompleted(id, completed),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['todos'] }),
  })

  const displayCompleted = mutation.isPending
    ? mutation.variables?.completed ?? todo.completed
    : todo.completed

  return (
    <div>
      <input
        type="checkbox"
        checked={displayCompleted}
        disabled={mutation.isPending}
        onChange={(event) =>
          mutation.mutate({ id: todo.id, completed: event.currentTarget.checked })
        }
      />
      <span style={{ opacity: mutation.isPending ? 0.5 : 1 }}>
        {todo.title}
      </span>
    </div>
  )
}
```

## Example: Optimistic Create With a Temporary ID (Single Writer)

```tsx
const createTodo = useMutation({
  mutationFn: (newTodo: CreateTodoInput) => api.createTodo(newTodo),
  onMutate: async (newTodo) => {
    await queryClient.cancelQueries({ queryKey: ['todos'] })
    const previousTodos = queryClient.getQueryData<Todo[]>(['todos'])

    // Add with temporary ID
    const optimisticTodo = {
      id: `temp-${Date.now()}`,
      ...newTodo,
      completed: false,
      createdAt: new Date().toISOString(),
    }

    queryClient.setQueryData<Todo[]>(['todos'], (old) =>
      old === undefined ? undefined : [...old, optimisticTodo]
    )

    return { previousTodos, optimisticTodo }
  },
  onError: (err, newTodo, context) => {
    queryClient.setQueryData(['todos'], context?.previousTodos)
  },
  onSuccess: (data, variables, context) => {
    // Replace temp todo with real one
    queryClient.setQueryData<Todo[]>(['todos'], (old) =>
      old?.map((todo) =>
        todo.id === context?.optimisticTodo.id ? data : todo
      )
    )
  },
  onSettled: () => queryClient.invalidateQueries({ queryKey: ['todos'] }),
})
```

Reconcile even if there was no cached list to patch: invalidation restarts an active initial read canceled by `onMutate`, and a mounted list gets the created row from the server.

## When to Use Each Approach

| Approach | Use When |
|----------|----------|
| Cache Manipulation | Update appears in multiple places, complex data structures |
| UI Variables | Update only visible in one component, simpler implementation |

## Context

- If you patch the cache optimistically, handle failure in `onError`. Pending-variable UI does not need a cache rollback.
- Cancel queries before optimistic update to prevent race conditions
- Return the `invalidateQueries` promise from `onSettled` to keep pending UI through an active refetch; an [offline refetch may remain paused](cache-invalidation.md#context).
- Capture the intended value in the submitted variables. Don't invert the latest cache value while still pending: a refetch can already contain the confirmed change before the mutation settles.
- For forms, consider if validation should block optimistic display
- Test error scenarios to verify rollback works correctly
