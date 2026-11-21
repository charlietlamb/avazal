import type { QueryClient } from "@tanstack/react-query";
import { forgetDeviceKey } from "@/data/device-cache/device-key";
import {
  keepDeviceCache,
  restoreDeviceCache,
} from "@/data/device-cache/persist";
import { forgetResumes } from "@/data/device-cache/resume-points";
import { clearEntries } from "@/data/device-cache/store";

const RESTORE_PATIENCE_MS = 400;
const RESTORE_MEASURE = "device-cache:restore";

let opened: Promise<void> | null = null;
let stopKeeping: (() => void) | null = null;
let generation = 0;

const patience = () =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, RESTORE_PATIENCE_MS);
  });

export const openDeviceCache = (queryClient: QueryClient, userId: string) => {
  const startedAt = performance.now();
  const openedIn = generation;
  opened ??= restoreDeviceCache(queryClient, userId)
    .catch(() => undefined)
    .then((written) => {
      performance.measure(RESTORE_MEASURE, { start: startedAt });
      if (openedIn === generation) {
        stopKeeping = keepDeviceCache(queryClient, userId, written);
      }
    });
  return Promise.race([opened, patience()]);
};

const closeDeviceCache = () => {
  generation += 1;
  stopKeeping?.();
  stopKeeping = null;
  opened = null;
  forgetDeviceKey();
  forgetResumes();
};

export const wipeDeviceCache = () => {
  closeDeviceCache();
  return clearEntries().catch(() => undefined);
};
