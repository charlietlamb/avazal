import type { QueryClient } from "@tanstack/react-query";
import {
  keepDeviceCache,
  restoreDeviceCache,
} from "@/data/device-cache/persist";

const RESTORE_PATIENCE_MS = 400;
const RESTORE_MEASURE = "device-cache:restore";

let opened: Promise<void> | null = null;

const patience = () =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, RESTORE_PATIENCE_MS);
  });

export const openDeviceCache = (queryClient: QueryClient, userId: string) => {
  const startedAt = performance.now();
  opened ??= restoreDeviceCache(queryClient, userId)
    .catch(() => undefined)
    .then(() => {
      performance.measure(RESTORE_MEASURE, { start: startedAt });
      keepDeviceCache(queryClient, userId);
    });
  return Promise.race([opened, patience()]);
};
