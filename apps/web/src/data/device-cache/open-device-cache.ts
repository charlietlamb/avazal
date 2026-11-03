import type { QueryClient } from "@tanstack/react-query";
import {
  keepDeviceCache,
  restoreDeviceCache,
} from "@/data/device-cache/persist";

const RESTORE_PATIENCE_MS = 400;

let opened: Promise<void> | null = null;

const patience = () =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, RESTORE_PATIENCE_MS);
  });

export const openDeviceCache = (queryClient: QueryClient, userId: string) => {
  opened ??= restoreDeviceCache(queryClient, userId)
    .catch(() => undefined)
    .then(() => {
      keepDeviceCache(queryClient, userId);
    });
  return Promise.race([opened, patience()]);
};
