export const KEEP_ON_DEVICE_MS = 24 * 60 * 60_000;

export const onDevice = (staleTime: number) =>
  ({ staleTime, gcTime: KEEP_ON_DEVICE_MS }) as const;
