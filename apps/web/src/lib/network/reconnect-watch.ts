import type { AppErrorTag } from "@/errors/app-error";

const OFFLINE_TAGS: ReadonlySet<AppErrorTag> = new Set([
  "Network",
  "ServerUnreachable",
]);

const PROBE_INTERVAL_MS = 3000;

export const isOffline = (tag: AppErrorTag) => OFFLINE_TAGS.has(tag);

export const makeReconnectWatch = ({
  probe,
  onReconnect,
  schedule,
}: {
  readonly probe: () => Promise<boolean>;
  readonly onReconnect: () => void;
  readonly schedule: (run: () => void, ms: number) => void;
}) => {
  let watching = false;
  const tick = () => {
    probe()
      .catch(() => false)
      .then((up) => {
        if (up) {
          watching = false;
          onReconnect();
          return;
        }
        schedule(tick, PROBE_INTERVAL_MS);
      });
  };
  return {
    start: () => {
      if (watching) {
        return;
      }
      watching = true;
      schedule(tick, PROBE_INTERVAL_MS);
    },
    watching: () => watching,
  };
};
