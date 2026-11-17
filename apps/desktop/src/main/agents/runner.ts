import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { setTimeout as delay } from "node:timers/promises";
import type {
  ClaimedRun,
  DeviceRunUpdate,
} from "@avazal/schema/agents/devices";
import { isFinal, type RunEvent } from "@avazal/schema/agents/runs/events";
import { agentProcess } from "./agent-process";
import { claudeEvents } from "./claude-events";
import { codexEvents } from "./codex-events";
import type { DeviceClient } from "./device-client";
import { createWorktree } from "./worktree";

export const runDevice = async (
  run: ClaimedRun,
  folder: string,
  command: string,
  path: string,
  client: Pick<DeviceClient, "events">,
  signal: AbortSignal
) => {
  const cwd = await createWorktree(folder, run.runId, signal);
  const prompt = `Requested by ${run.requesterName ?? "a teammate"} in Avazal\n\n${run.prompt}`;
  const args =
    run.harness === "claude"
      ? [
          "-p",
          prompt,
          "--permission-mode",
          "acceptEdits",
          "--output-format",
          "stream-json",
          "--verbose",
        ]
      : ["exec", "--full-auto", "--json", prompt];
  const child = spawn(command, args, {
    cwd,
    env: { ...process.env, PATH: path },
    stdio: ["ignore", "pipe", "pipe"],
    detached: process.platform !== "win32",
  });
  const lifecycle = agentProcess(child);
  const { terminate } = lifecycle;
  signal.addEventListener("abort", terminate, { once: true });
  if (signal.aborted) {
    terminate();
  }
  let terminal: Extract<RunEvent, { _tag: "StateChanged" }> | undefined;
  let closed = false;
  let seq = 0;
  const pending: DeviceRunUpdate["events"][number][] = [];
  const append = (event: RunEvent) => {
    if (event._tag === "StateChanged" && isFinal(event.state)) {
      terminal = event;
      return;
    }
    pending.push({ event, key: `device:${run.runId}:${seq++}` });
  };
  const lines = createInterface({ input: child.stdout });
  lines.on("line", (line) => {
    try {
      const input: unknown = JSON.parse(line);
      for (const event of run.harness === "claude"
        ? claudeEvents(input)
        : codexEvents(input)) {
        append(event);
      }
    } catch {
      return;
    }
  });
  child.stderr.resume();
  const exited = lifecycle.exited.then((code) => {
    const event: RunEvent =
      code === 0
        ? (terminal ?? { _tag: "StateChanged", state: "done" })
        : {
            _tag: "StateChanged",
            state: "failed",
            detail:
              code === null
                ? "The local agent could not start."
                : "The local agent exited unsuccessfully.",
          };
    pending.push({ event, key: `device:${run.runId}:${seq++}` });
    closed = true;
  });
  try {
    while (!signal.aborted) {
      const batch = pending.slice(0, 128);
      try {
        const result = await client.events(
          run.runId,
          { events: batch },
          AbortSignal.any([signal, AbortSignal.timeout(15_000)])
        );
        pending.splice(0, batch.length);
        if (isFinal(result.state)) {
          terminate();
          break;
        }
      } catch {
        if (signal.aborted) {
          break;
        }
      }
      if (closed && pending.length === 0) {
        break;
      }
      if (pending.length > 10_000) {
        terminate();
        throw new Error("Local output exceeded its delivery buffer.");
      }
      await delay(300, undefined, { signal }).catch(() => undefined);
    }
  } finally {
    terminate();
    await exited;
    lifecycle.dispose();
    lines.close();
    signal.removeEventListener("abort", terminate);
  }
};
