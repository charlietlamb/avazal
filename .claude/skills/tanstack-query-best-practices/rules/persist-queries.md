# persist-queries: Configure Query Persistence for Offline Support

## Priority: LOW

## Explanation

TanStack Query can persist the cache to storage (localStorage, IndexedDB, AsyncStorage) and restore it on app load. This enables offline support and faster startup by eliminating initial loading states.

These examples are for public data, not a replacement for [Avazal's sealed per-user cache](../../../../apps/web/src/data/device-cache/persist.ts). Review both query keys and payloads before allowlisting a family. By default, dehydration includes successful queries and paused mutations (including their variables). The shared options below restrict queries to a known public family and exclude all mutations unless a durable mutation queue is explicitly designed and reviewed.

## Bad Example

```tsx
// No persistence - always starts fresh
const queryClient = new QueryClient()

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <MyApp />
    </QueryClientProvider>
  )
}

// User refreshes page:
// 1. Empty cache
// 2. Loading spinners everywhere
// 3. Refetch all data
// Poor offline experience
```

## Good Example: Basic Persistence with localStorage

```tsx
import { QueryClient, type DehydrateOptions } from '@tanstack/react-query'
import { createSyncStoragePersister } from '@tanstack/query-sync-storage-persister'
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client'

const maxAge = 1000 * 60 * 60 * 24
const dehydrateOptions = {
  shouldDehydrateQuery: (query) =>
    query.queryKey[0] === 'public-catalog' && query.state.status === 'success',
  shouldDehydrateMutation: () => false,
} satisfies DehydrateOptions

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      gcTime: maxAge,
      staleTime: 1000 * 60 * 5,     // 5 minutes
    },
  },
})

const persister = createSyncStoragePersister({
  storage: typeof window === 'undefined' ? undefined : window.localStorage,
  key: 'PUBLIC_CATALOG_CACHE',
})
const persistOptions = { persister, maxAge, dehydrateOptions }

function App() {
  return (
    <PersistQueryClientProvider
      client={queryClient}
      persistOptions={persistOptions}
    >
      <MyApp />
    </PersistQueryClientProvider>
  )
}
```

## Good Example: Async Persistence with IndexedDB

Reuse the same client and allowlist, replacing the persister. To retain the cache for seven days, set both `maxAge` and the client's `gcTime` to seven days.

```tsx
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister'
import { get, set, del } from 'idb-keyval'

const persister = createAsyncStoragePersister({
  storage: {
    getItem: async (key) => await get(key),
    setItem: async (key, value) => await set(key, value),
    removeItem: async (key) => await del(key),
  },
  key: 'PUBLIC_CATALOG_CACHE',
})

function App() {
  return (
    <PersistQueryClientProvider
      client={queryClient}
      persistOptions={{
        persister,
        maxAge,
        dehydrateOptions,
        buster: APP_VERSION,  // Bust cache on app updates
      }}
    >
      <MyApp />
    </PersistQueryClientProvider>
  )
}
```

## Good Example: Selective Persistence Outside React

Outside React, reuse the same allowlist and retention options. Wait for the restore promise before mounting query consumers, and unsubscribe when the owning lifecycle ends. For React apps, prefer the provider above.

```tsx
import { persistQueryClient } from '@tanstack/react-query-persist-client'

const [unsubscribe, restored] = persistQueryClient({
  queryClient,
  ...persistOptions,
})
await restored
```

## Good Example: React Native with AsyncStorage

```tsx
import AsyncStorage from '@react-native-async-storage/async-storage'
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister'

const persister = createAsyncStoragePersister({
  storage: AsyncStorage,
  key: 'PUBLIC_CATALOG_CACHE',
})

const persistOptions = { persister, maxAge, dehydrateOptions }
```

## Good Example: Handling Restoration Loading

If the app needs a separate restoration screen, read the restoration context from a child of the persistence provider. With a mounted query tree, the provider already prevents queries from fetching while the cache is restoring. For work that must run after the initial restore, use the provider’s [`onSuccess` callback](https://tanstack.com/query/v5/docs/framework/react/plugins/persistQueryClient#persistqueryclientprovider); the provider remains in the restoring state until a returned promise settles.

```tsx
import { useIsRestoring } from '@tanstack/react-query'
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client'

function App() {
  return (
    <PersistQueryClientProvider
      client={queryClient}
      persistOptions={persistOptions}
    >
      <RestorationGate />
    </PersistQueryClientProvider>
  )
}

function RestorationGate() {
  return useIsRestoring() ? <SplashScreen /> : <MainApp />
}
```

## Persistence Configuration

| Option | Purpose |
|--------|---------|
| `maxAge` | Maximum cache age before considered invalid |
| `buster` | String to invalidate cache (use app version) |
| `dehydrateOptions.shouldDehydrateQuery` | Filter which queries to persist |
| `dehydrateOptions.shouldDehydrateMutation` | Filter which mutations to persist; paused mutations are included by default |

## Context

- Requires `@tanstack/react-query-persist-client` package
- Set `gcTime` at least as high as `maxAge`; the default five minutes can discard restored queries early. See the [persistence reference](https://tanstack.com/query/v5/docs/framework/react/plugins/persistQueryClient).
- Use a versioned key or `buster` to discard old snapshots when the payload or allowlist changes. Dehydration filters saves, not reads; don't reuse an unfiltered cache namespace.
- Don't persist sensitive data or real-time data
- IndexedDB is better than localStorage for large caches
- Restored data is still subject to staleTime checks
- Works well with `networkMode: 'offlineFirst'`
