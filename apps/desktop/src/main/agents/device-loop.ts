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
  signal: AbortSignal,
  detectAgents: typeof detect = detect
) => {
  const id = await store.device(scope);
  const detected = await detectAgents();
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
        let stopping: Promise<unknown> | undefined;
        const stop = () => {
          stopping ??= client
            .events(
              run.runId,
              {
                events: [
                  {
                    key: "device-owner-stopped",
                    event: {
                      _tag: "StateChanged",
                      state: "failed",
                      detail: "Stopped on the owner's computer.",
                    },
                  },
                ],
              },
              AbortSignal.timeout(5000)
            )
            .catch(() => undefined);
        };
        signal.addEventListener("abort", stop, { once: true });
        const folder = store
          .list(scope)
          .find(({ id: folderId }) => folderId === run.folderId);
        const agent = detected.agents.find(
          ({ harness }) => harness === run.harness
        );
        try {
          if (signal.aborted) {
            stop();
            break;
          }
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
        } finally {
          signal.removeEventListener("abort", stop);
          await stopping;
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
