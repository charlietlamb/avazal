import { expect, test } from "bun:test";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { AgentDeviceId } from "@avazal/schema/agents/device-id";
import type { DeviceRunUpdate } from "@avazal/schema/agents/devices";
import { AgentRunId } from "@avazal/schema/agents/runs/ids";
import { deviceLoop } from "./device-loop";
import { openFolders } from "./folders";
import { withRepo } from "./test-repo";

test.each([
  false,
  true,
])("owner shutdown posts a best-effort final failure (offline: %s)", (offline) =>
  withRepo(async (root) => {
    const cipher = {
      available: () => Promise.resolve(true),
      encrypt: (text: string) => Promise.resolve(Buffer.from(text)),
      decrypt: (data: Buffer) => Promise.resolve(data.toString()),
    };
    const store = await openFolders(join(root, "settings.bin"), cipher);
    const id = await store.device("org:sam");
    await store.add("org:sam", root);
    const folder = store.list("org:sam")[0];
    if (folder === undefined) {
      throw new Error("Missing shared folder");
    }
    const command = join(root, "codex");
    await writeFile(
      command,
      `#!${process.execPath}\nsetInterval(()=>{},1000);\n`,
      { mode: 0o700 }
    );
    const abort = new AbortController();
    const received: DeviceRunUpdate["events"][number][] = [];
    let stoppedSignal: AbortSignal | undefined;
    await deviceLoop(
      "org:sam",
      store,
      {
        session: () => Promise.resolve("org:sam"),
        report: (_id, report) =>
          Promise.resolve({
            ...report,
            id: AgentDeviceId.make(id),
            owner: { userId: "sam", name: "Sam" },
            online: true,
            canStart: true,
          }),
        claim: () =>
          Promise.resolve({
            runId: AgentRunId.make("arun_stop"),
            harness: "codex",
            folderId: folder.id,
            prompt: "Review",
            title: "Review",
          }),
        events: (_runId, update, signal) => {
          if (update.events.some(({ key }) => key === "device-owner-stopped")) {
            received.push(...update.events);
            stoppedSignal = signal;
            return offline
              ? Promise.reject(new Error("Offline"))
              : Promise.resolve({ state: "failed" });
          }
          abort.abort();
          return Promise.resolve({ state: "working" });
        },
      },
      abort.signal,
      () =>
        Promise.resolve({
          path: process.env.PATH ?? "",
          agents: [{ harness: "codex", label: "Codex", command }],
        })
    );
    expect(received).toEqual([
      {
        key: "device-owner-stopped",
        event: {
          _tag: "StateChanged",
          state: "failed",
          detail: "Stopped on the owner's computer.",
        },
      },
    ]);
    expect(stoppedSignal?.aborted).toBe(false);
  }));
