import { hostname } from "node:os";
import { setTimeout as delay } from "node:timers/promises";
import { detect } from "./detect";
import type { DeviceClient } from "./device-client";
import type { FolderStore } from "./folders";
import { runDevice } from "./runner";

export const deviceLoop = async (
  scope: string,
  store: FolderStore,
  client: DeviceClient,
  signal: AbortSignal
) => {
  const id = await store.device(scope);
  const detected = await detect();
  const report = () =>
    client.report(
      id,
      {
        name: hostname(),
        agents: detected.agents.map(({ harness, label }) => ({
          harness,
          label,
        })),
        folders: store
          .list(scope)
          .map(({ id: folderId, label }) => ({ id: folderId, label })),
      },
      AbortSignal.any([signal, AbortSignal.timeout(10_000)])
    );
  await report();
  const heartbeat = setInterval(() => {
    report().catch(() => undefined);
  }, 30_000);
  try {
    while (!signal.aborted) {
      try {
        const run = await client.claim(
          id,
          AbortSignal.any([signal, AbortSignal.timeout(30_000)])
        );
        if (run === null) {
          continue;
        }
        const folder = store
          .list(scope)
          .find(({ id: folderId }) => folderId === run.folderId);
        const agent = detected.agents.find(
          ({ harness }) => harness === run.harness
        );
        try {
          if (folder === undefined || agent === undefined) {
            throw new Error(
              "The shared folder or local agent is no longer available."
            );
          }
          await runDevice(
            run,
            folder.path,
            agent.command,
            detected.path,
            client,
            signal
          );
        } catch {
          if (!signal.aborted) {
            await client.events(
              run.runId,
              {
                events: [
                  {
                    event: {
                      _tag: "StateChanged",
                      state: "failed",
                      detail:
                        "The local agent could not run in the shared folder.",
                    },
                    key: "device-start-failed",
                  },
                ],
              },
              signal
            );
          }
        }
      } catch {
        if (!signal.aborted) {
          await delay(5000, undefined, { signal }).catch(() => undefined);
        }
      }
    }
  } finally {
    clearInterval(heartbeat);
  }
};
