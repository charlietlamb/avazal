import { expect, test } from "bun:test";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { DeviceRunUpdate } from "@avazal/schema/agents/devices";
import { AgentRunId } from "@avazal/schema/agents/runs/ids";
import { runDevice } from "./runner";
import { withRepo } from "./test-repo";

test("Claude accepts edits without bypassing permissions", () =>
  withRepo(async (root) => {
    const command = join(root, "claude");
    await writeFile(
      command,
      `#!${process.execPath}\nconsole.log(JSON.stringify({type:'assistant',message:{id:'args',content:[{type:'text',text:JSON.stringify(process.argv.slice(2))}]}}));\n`,
      { mode: 0o700 }
    );
    const received: DeviceRunUpdate["events"][number][] = [];
    await runDevice(
      {
        runId: AgentRunId.make("arun_edits"),
        harness: "claude",
        folderId: "project",
        prompt: "Edit files",
        title: "Edit files",
      },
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
    const text = received.find(({ event }) => event._tag === "TextDone")?.event;
    if (text?._tag !== "TextDone") {
      throw new Error("Missing Claude arguments");
    }
    expect(JSON.parse(text.text)).toEqual([
      "-p",
      "Requested by a teammate in Avazal\n\nEdit files",
      "--permission-mode",
      "acceptEdits",
      "--output-format",
      "stream-json",
      "--verbose",
    ]);
  }));
