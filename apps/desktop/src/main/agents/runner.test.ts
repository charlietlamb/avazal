import { expect, test } from "bun:test";
import { realpath, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type {
  ClaimedRun,
  DeviceRunUpdate,
} from "@avazal/schema/agents/devices";
import { AgentRunId } from "@avazal/schema/agents/runs/ids";
import { runDevice } from "./runner";
import { withRepo } from "./test-repo";
import { createWorktree } from "./worktree";

const run: ClaimedRun = {
  runId: AgentRunId.make("arun_runner"),
  harness: "codex",
  folderId: "folder",
  prompt: "Quotes ' ; $(not-a-command)",
  title: "Review",
  requesterName: "Sam",
};

test("runs argv in a separate worktree, delivers text and retries stable event keys", () =>
  withRepo(async (root) => {
    const command = join(root, "fake agent");
    await writeFile(
      command,
      `#!${process.execPath}\nconsole.log(JSON.stringify({type:'item.completed',item:{id:'a',type:'agent_message',text:JSON.stringify({args:process.argv.slice(2),cwd:process.cwd()})}}));\n`,
      { mode: 0o700 }
    );
    const received: DeviceRunUpdate["events"][number][] = [];
    let failed = false;
    await runDevice(
      run,
      root,
      command,
      process.env.PATH ?? "",
      {
        events: (_id, update) => {
          if (update.events.length > 0 && !failed) {
            failed = true;
            received.push(...update.events);
            throw new Error("Temporary disconnect");
          }
          received.push(...update.events);
          return Promise.resolve({
            state: update.events.some(
              ({ event }) => event._tag === "StateChanged"
            )
              ? "done"
              : "working",
          });
        },
      },
      AbortSignal.timeout(5000)
    );
    const text = received.find(({ event }) => event._tag === "TextDone")?.event;
    expect(text?._tag).toBe("TextDone");
    if (text?._tag !== "TextDone") {
      throw new Error("Missing text");
    }
    expect(JSON.parse(text.text)).toEqual({
      args: [
        "exec",
        "--full-auto",
        "--json",
        `Requested by Sam in Avazal\n\n${run.prompt}`,
      ],
      cwd: await realpath(join(root, ".avazal", "worktrees", run.runId)),
    });
    expect(
      received
        .filter(({ event }) => event._tag === "TextDone")
        .map(({ key }) => key)
    ).toEqual(["device:arun_runner:0", "device:arun_runner:0"]);
  }));

test("a nonzero exit fails even after a success line", () =>
  withRepo(async (root) => {
    const command = join(root, "fake");
    await writeFile(
      command,
      `#!${process.execPath}\nconsole.log(JSON.stringify({type:'turn.completed'}));process.exit(1);\n`,
      { mode: 0o700 }
    );
    const received: DeviceRunUpdate["events"][number][] = [];
    await runDevice(
      run,
      root,
      command,
      process.env.PATH ?? "",
      {
        events: (_id, update) => {
          received.push(...update.events);
          return Promise.resolve({ state: "working" });
        },
      },
      AbortSignal.timeout(5000)
    );
    expect(received.at(-1)?.event).toMatchObject({
      _tag: "StateChanged",
      state: "failed",
    });
  }));

test("kills a quiet child when the server reports cancellation", () =>
  withRepo(async (root) => {
    const command = join(root, "fake");
    await writeFile(
      command,
      `#!${process.execPath}\nsetInterval(()=>{},1000);\n`,
      { mode: 0o700 }
    );
    await runDevice(
      run,
      root,
      command,
      process.env.PATH ?? "",
      { events: async () => ({ state: "cancelled" }) },
      AbortSignal.timeout(5000)
    );
  }));

test("rejects worktree traversal before executing git", () =>
  withRepo(async (root) => {
    await expect(
      createWorktree(root, "arun_../../escape", AbortSignal.timeout(5000))
    ).rejects.toThrow("Invalid run id");
  }));
