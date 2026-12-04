---
name: tanstack-query-best-practices
description: Use when implementing or reviewing TanStack Query v5 data fetching, caching, prefetching, mutations, SSR, or server state.
---

# TanStack Query best practices

Use the existing [Avazal query client](../../../apps/web/src/query-client.ts) and its [defaults, retry and error policy](../../../apps/web/src/lib/network/make-query-client.ts). Account for its structural sharing and central error reporting before overriding either. Use [inline errors in dialogs and a shared toast outside them](../../../docs/design/dialogs-spec.md#report-failures-once), not both. Follow [Avazal’s router](../../../apps/web/src/router.tsx) for intent preloading, with data freshness owned by Query, and [its sealed, per-user cache](../../../apps/web/src/data/device-cache/persist.ts) for eligible persisted queries; generic SSR and localStorage examples below are reference patterns, not replacements for app wiring.

## Critical: query identity and freshness

- Use [array keys](rules/qk-array-structure.md), [include all query dependencies](rules/qk-include-dependencies.md), and keep every part [JSON-serializable](rules/qk-serializable.md). Organize keys [from entity to ID to filters](rules/qk-hierarchical-organization.md); use [typed key and options factories](rules/qk-factory-pattern.md) when keys have multiple consumers.
- Choose [staleTime](rules/cache-stale-time.md) by data volatility and [gcTime](rules/cache-gc-time.md) by inactive retention; do not confuse either with how long the app persists data. In Avazal, `gcTime` of at least one day also makes successful queries with data eligible for the sealed device cache; do not raise it solely for in-memory retention without checking persistence. Set sensible [QueryClient defaults](https://tanstack.com/query/v5/docs/framework/react/guides/important-defaults) rather than repeating per-query overrides.
- [Invalidate precisely](rules/cache-invalidation.md). [Placeholder data, initial data, and keepPreviousData](rules/cache-placeholder-vs-initial.md) are not interchangeable: placeholders are observer-local, while initial data populates the cache.

## High: writes and failures

- [Reconcile every affected query after a mutation](rules/mut-invalidate-queries.md) through targeted invalidation, updating authoritative returned data, or both. For [optimistic writes](rules/mut-optimistic-updates.md), prefer pending variables when writes can overlap. If patching the cache, cancel affected refetches and undo only the failed change; restore a whole snapshot only when no other writer can update that cache entry while the mutation is pending. Use `isPending` for loading UI and [useMutationState](rules/mut-mutation-state.md) across components. See [mutation callback semantics](https://tanstack.com/query/v5/docs/framework/react/guides/mutations#consecutive-mutations) before putting required work in a per-call callback: it can be skipped on unmount or a later mutation.
- [Route errors to an appropriate boundary and reset on retry](rules/err-error-boundaries.md); keep useful previous data when appropriate, without hiding a failure. Configure [query retries](https://tanstack.com/query/v5/docs/framework/react/guides/query-retries) deliberately, not to mask validation, authorization, or planned cancellation. Do not retry a write with an unknown outcome as though it never ran: [Avazal’s operation receipt tests](../../../apps/web/src/chat/api/operation-request.test.ts) cover lost and malformed successful responses.

## Medium: loading, parallel work, pagination and SSR

- [Prefetch on hover or focus](rules/pf-intent-prefetch.md), or in a route loader. Set freshness for prefetched data, including the consuming query. See [prefetchQuery and ensureQueryData](https://tanstack.com/query/v5/docs/framework/react/guides/prefetching) for choosing speculative fetches versus a loader that needs data.
- Run independent requests together and use [useQueries for dynamic parallel requests](rules/parallel-use-queries.md). [Pass TanStack’s AbortSignal](rules/query-cancellation.md) through to the transport, including when an optimistic write cancels an old read.
- Set `initialPageParam` and [`getNextPageParam`](rules/inf-page-params.md); return `undefined` or `null` when there is no next page. Add `getPreviousPageParam` when fetching backwards. [Guard automatic pagination](https://tanstack.com/query/v5/docs/framework/react/guides/infinite-queries) with `hasNextPage && !isFetching` before calling `fetchNextPage()`. Pages share one cache entry, so use `isFetchingNextPage` for the loading indicator, not as the only guard: a next-page request can cancel an in-flight background refetch. Consider [maxPages](https://tanstack.com/query/v5/docs/framework/react/guides/infinite-queries#what-if-i-want-to-limit-the-number-of-pages) for long lists.
- Use [dehydration and HydrationBoundary](rules/ssr-dehydration.md) when there is server-prefetched query data: isolate the server QueryClient per request and set a nonzero stale time on the consuming client query or its client defaults when an immediate refetch would be redundant.

## Lower: rendering and offline behavior

- Use [select](rules/perf-select-transform.md) to subscribe to the data actually rendered. Understand [structural sharing and tracked properties](https://tanstack.com/query/v5/docs/framework/react/guides/render-optimizations) before overriding `notifyOnChangeProps` or adding memoization.
- Match [network mode](rules/network-mode.md) to whether the query can execute offline; model paused reads and writes distinctly from loading and errors. See [persistence](rules/persist-queries.md) for hydration, retention and cache busting; do not persist private data through the generic localStorage examples.

The linked rule files contain the rationale, incorrect and correct examples, and when to apply or skip each pattern.
