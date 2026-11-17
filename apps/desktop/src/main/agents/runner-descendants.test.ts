import { expect, test } from "bun:test";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { DeviceRunUpdate } from "@avazal/schema/agents/devices";
import { AgentRunId } from "@avazal/schema/agents/runs/ids";
import { exec } from "./detect";
import { runDevice } from "./runner";
import { withRepo } from "./test-repo";

test("reports a spawn failure without waiting for an exit event", () =>
  withRepo(async (root) => {
    const received: DeviceRunUpdate["events"][number][] = [];
    await runDevice(
      {
        runId: AgentRunId.make("arun_missing"),
        harness: "codex",
        folderId: "project",
        prompt: "Review",
        title: "Review",
      },
      root,
      join(root, "missing-cli"),
      process.env.PATH ?? "",
      {
        events: (_id, update) => {
          received.push(...update.events);
          return Promise.resolve({ state: "working" });
        },
      },
      AbortSignal.timeout(2500)
    );
    expect(received.at(-1)?.event).toMatchObject({
      _tag: "StateChanged",
      state: "failed",
      detail: "The local agent could not start.",
    });
  }));

test.skipIf(process.platform === "win32")(
  "cleans up background descendants after the CLI exits without waiting for EOF",
  () =>
    withRepo(async (root) => {
      const command = join(root, "background-cli");
      await writeFile(
        command,
        `#!${process.execPath}\nconst {spawn}=require('node:child_process');const child=spawn(process.execPath,['-e',"process.on('SIGTERM',()=>{});setInterval(()=>{},1000);setTimeout(()=>process.exit(),10000)"],{stdio:['ignore','inherit','inherit']});child.unref();console.log(JSON.stringify({type:'item.completed',item:{id:'pid',type:'agent_message',text:String(child.pid)}}));\n`,
        { mode: 0o700 }
      );
      const received: DeviceRunUpdate["events"][number][] = [];
      let pid: number | undefined;
      try {
        await runDevice(
          {
            runId: AgentRunId.make("arun_background"),
            harness: "codex",
            folderId: "project",
            prompt: "Review",
            title: "Review",
          },
          root,
          command,
          process.env.PATH ?? "",
          {
            events: (_id, update) => {
              received.push(...update.events);
              const text = update.events.find(
                ({ event }) => event._tag === "TextDone"
              )?.event;
              if (text?._tag === "TextDone") {
                pid = Number(text.text);
              }
              return Promise.resolve({ state: "working" });
            },
          },
          AbortSignal.timeout(2500)
        );
        expect(received.at(-1)?.event).toMatchObject({
          _tag: "StateChanged",
          state: "done",
        });
        expect(pid).toBeGreaterThan(0);
        const { stdout } = await exec("ps", [
          "-o",
          "stat=",
          "-p",
          String(pid),
        ]).catch(() => ({ stdout: "" }));
        expect(stdout.trim() === "" || stdout.trim().startsWith("Z")).toBe(
          true
        );
      } finally {
        if (pid !== undefined) {
          try {
            process.kill(pid, "SIGKILL");
          } catch {
            /* Already reaped. */
          }
        }
      }
    })
);
