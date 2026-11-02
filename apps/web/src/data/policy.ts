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
