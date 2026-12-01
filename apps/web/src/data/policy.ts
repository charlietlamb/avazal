import type { Query } from "@tanstack/react-query";

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

export const STREAMED = {
  staleTime: Number.POSITIVE_INFINITY,
  gcTime: DAY,
  refetchOnWindowFocus: false,
} as const;

export const polled = (staleTime: number) =>
  ({
    staleTime,
    gcTime: DAY,
    refetchOnWindowFocus: true,
  }) as const;

export const LONG_LIVED_MS = DAY;

export const isLongLived = (query: Query) => query.gcTime >= LONG_LIVED_MS;

export const POLL = {
  live: 1000,
  pending: 1500,
  syncing: 2000,
  preparing: 3000,
  steady: 5000,
  slow: 15_000,
  idle: 30_000,
  background: 60_000,
  rare: 300_000,
} as const;

const MAX_DOUBLINGS = 5;

export const backoffPoll = (polls: number) =>
  Math.min(
    POLL.live * 2 ** Math.min(Math.max(polls - 1, 0), MAX_DOUBLINGS),
    POLL.idle
  );

export const pollWhile =
  <T>(busy: (data: T) => boolean, every: number) =>
  ({ state }: { readonly state: { readonly data: T | undefined } }) =>
    state.data !== undefined && busy(state.data) ? every : false;
