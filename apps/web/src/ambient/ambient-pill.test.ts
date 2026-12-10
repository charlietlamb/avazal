import { describe, expect, test } from "bun:test";
import type { RunState } from "@avazal/harnesses/schema/run-state";
import type { RunView } from "@avazal/schema/agents/runs/run";
import type { Transcript } from "@avazal/schema/agents/runs/transcript";
import { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { pillRun, runPhase, runResult } from "@/ambient/ambient-pill";

const run = (id: string, state: RunState, at = 0): RunView =>
  ({
    id: `arun_${id}`,
    state,
    title: `Run ${id}`,
    createdAt: new Date(at),
  }) as unknown as RunView;

describe("pillRun", () => {
  test("a message without trigger runs has no pill", () => {
    expect(pillRun([])).toBeNull();
  });

  test("the latest shown trigger run wins", () => {
    expect(
      pillRun([
        run("old", "failed", 1),
        run("new", "done", 2),
        run("gone", "cancelled", 3),
      ])?.id
    ).toBe(run("new", "done").id);
  });

  test("cancelled or undone runs show no pill", () => {
    expect(pillRun([run("c", "cancelled"), run("u", "undone")])).toBeNull();
  });
});

describe("runPhase", () => {
  test.each([
    ["queued", "running"],
    ["working", "running"],
    ["needs_input", "running"],
    ["review", "done"],
    ["done", "done"],
    ["failed", "failed"],
    ["cancelled", null],
    ["undone", null],
  ] as const)("%s → %s", (state, phase) => {
    expect(runPhase(state)).toBe(phase);
  });
});

describe("runResult", () => {
  const withParts = (parts: readonly unknown[]) =>
    ({ parts }) as unknown as Transcript;

  test("a pull request is the result", () => {
    expect(
      runResult(
        run("r", "done"),
        withParts([{ _tag: "PullRequest", number: 812 }])
      )
    ).toBe("PR #812");
  });

  test("without a pull request the run title is the result", () => {
    expect(runResult(run("r", "done"), undefined)).toBe("Run r");
    expect(runResult(run("r", "done"), withParts([]))).toBe("Run r");
  });
});

describe("a run title that repeats a Slack quote", () => {
  const url = "https://example.slack.com/archives/C123/p1720000000123456";
  const title = `Release is live. [Swap thread](${url})`;
  const share = {
    _tag: "MessageShare",
    conversationExternalId: ExternalId.make("C123"),
    messageId: ExternalId.make("1720000000.123456"),
    preview: { authorName: null, text: "Swap complete" },
  } as const;
  const message: ChatMessage = {
    conversationId: ConversationId.make("chcv_team"),
    id: ExternalId.make("m1"),
    sentAt: new Date(0),
    author: { _tag: "Unknown" },
    kind: "message",
    system: null,
    content: {
      blocks: [
        {
          _tag: "Section",
          inlines: [
            { _tag: "Text", text: "Release is live. " },
            { _tag: "Link", url, text: "Swap thread" },
          ],
        },
      ],
    },
    attachments: [share],
    thread: null,
    editedAt: null,
    restricted: null,
    files: [],
    reactions: [],
    pinned: false,
    deletedAt: null,
  };

  test("hides both full and truncated copies of the permalink", () => {
    for (const label of [title, `${title.slice(0, 79)}…`]) {
      expect(runResult({ title: label }, undefined, message)).toBeNull();
    }
  });

  test("keeps titles without a matching rich quote or a displayed permalink", () => {
    for (const attachment of [
      { ...share, preview: null },
      { ...share, messageId: ExternalId.make("1720000000.654321") },
    ]) {
      expect(
        runResult({ title }, undefined, {
          ...message,
          attachments: [attachment],
        })
      ).toBe(title);
    }
    for (const label of ["Deploy checks finished", "Release is live…"]) {
      expect(runResult({ title: label }, undefined, message)).toBe(label);
    }
  });

  test("keeps a pull request result even when the title repeats the quote", () => {
    const parts = [{ _tag: "PullRequest", number: 812 }];
    expect(
      runResult({ title }, { parts } as unknown as Transcript, message)
    ).toBe("PR #812");
  });
});
