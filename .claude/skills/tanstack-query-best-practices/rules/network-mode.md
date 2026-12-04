# network-mode: Configure Network Mode for Offline Support

## Priority: LOW

## Explanation

TanStack Query's `networkMode` controls how queries and mutations behave when there's no network connection. Configure it based on your app's offline requirements: always fetch, pause when offline, or work entirely offline.

## Bad Example

```tsx
// Not considering offline behavior
const { data } = useQuery({
  queryKey: ['todos'],
  queryFn: fetchTodos,
  // Default networkMode: 'online'
  // Query pauses with no feedback when offline
})

// User goes offline, sees stale data with no indication
// Mutations silently queue with no UI feedback
```

## Good Example: Default Online Mode with Offline UI

```tsx
// Show clear offline state to users
function TodoList() {
  const { data, fetchStatus } = useQuery({
    queryKey: ['todos'],
    queryFn: fetchTodos,
    networkMode: 'online',  // Default - pauses when offline
  })

  // fetchStatus: 'fetching' | 'paused' | 'idle'
  // 'paused' means waiting for network

  return (
    <div>
      {fetchStatus === 'paused' && (
        <Banner>{data ? 'Fetch paused. Showing cached data.' : 'Waiting to fetch.'}</Banner>
      )}
      {data && <TodoItems todos={data} />}
    </div>
  )
}
```

## Good Example: Always Mode for Offline-First

```tsx
// App works offline with local data
const { data, error } = useQuery({
  queryKey: ['todos'],
  queryFn: async () => {
    // Try network first
    try {
      const todos = await fetchTodosFromServer()
      await saveToLocalDB(todos)  // Sync to local
      return todos
    } catch (e) {
      // Fall back to local data
      return getFromLocalDB()
    }
  },
  networkMode: 'always',  // Always runs queryFn, even offline
})

// Or set globally
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      networkMode: 'always',
    },
    mutations: {
      networkMode: 'always',
    },
  },
})
```

## Good Example: Offline-First Mode

```tsx
const { data } = useQuery({
  queryKey: ['user-preferences'],
  queryFn: fetchPreferences,
  networkMode: 'offlineFirst',
  // Attempts queryFn offline too; any configured retries pause while offline
})
```

## Good Example: Mutation Offline Queue

Render queued writes separately from confirmed data using [pending mutation variables](mut-optimistic-updates.md). Concurrent writes remain independent: a failed write leaves the pending list without rolling back another submission. Report each failure through a mutation-level callback or the shared mutation error handler, not the observer’s `isError`, which tracks the latest submission. In Avazal, use [the shared mutation error handler](../../../../apps/web/src/lib/network/make-query-client.ts) unless the failure is [handled inline](../../../../docs/design/dialogs-spec.md#report-failures-once); do not report it in both places.

```tsx
const createTodoKey = ['todos', 'create'] as const

function TodoApp() {
  const queryClient = useQueryClient()

  const addTodo = useMutation({
    mutationKey: createTodoKey,
    mutationFn: createTodo,
    networkMode: 'online',
    onError: (error, input) => reportAddFailure(input, error),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['todos'] }),
  })

  const pending = useMutationState({
    filters: { mutationKey: createTodoKey, exact: true, status: 'pending' },
    select: ({ mutationId, state }) => ({
      id: mutationId,
      input: state.variables as Parameters<typeof createTodo>[0],
      paused: state.isPaused,
    }),
  })

  return (
    <div>
      <NewTodoForm onSubmit={input => addTodo.mutate(input)} />
      {pending.length > 0 && (
        <ul aria-label="Pending changes">
          {pending.map(({ id, input, paused }) => (
            <li key={id}>
              {input.title} — {paused ? 'Waiting to sync' : 'Syncing'}
            </li>
          ))}
        </ul>
      )}
      <TodoList />
    </div>
  )
}
```

## Network Mode Comparison

| Mode | Behavior | Use Case |
|------|----------|----------|
| `'online'` (default) | Pauses when offline, resumes when online | Most apps, show offline state |
| `'always'` | Always runs queryFn regardless of network | Offline-first apps, local-only data |
| `'offlineFirst'` | Tries once, then waits for network if fails | Best-effort offline |

## Good Example: Online Status Detection

```tsx
import { onlineManager } from '@tanstack/react-query'
import { useSyncExternalStore } from 'react'

// React to online/offline changes
function NetworkStatus() {
  const isOnline = useSyncExternalStore(
    onlineManager.subscribe,
    () => onlineManager.isOnline(),
    () => true,
  )

  return (
    <div className={isOnline ? 'online' : 'offline'}>
      {isOnline ? 'Connected' : 'Offline'}
    </div>
  )
}

// Manually override online detection (for testing)
onlineManager.setOnline(false)
```

## Context

- Default `'online'` mode is best for most apps
- `fetchStatus: 'paused'` means the fetch is waiting to start or resume. Use `onlineManager` to distinguish offline from a retry paused while the app is unfocused.
- Paused online-mode mutations can resume on reconnect while the client is mounted. Pauses can also be caused by a serial mutation scope, so don't assume every paused write is offline. Surviving reloads requires [explicit persistence](persist-queries.md) and a default mutation function for restoring queued writes; review repeat safety before enabling it.
- Use `onlineManager` to detect and control online state
- Combine with optimistic updates for seamless offline UX
- Consider service workers for true offline support
