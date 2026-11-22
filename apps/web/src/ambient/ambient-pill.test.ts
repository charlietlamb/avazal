import { describe, expect, test } from "bun:test";
import type { RunState } from "@avazal/schema/agents/runs/events";
import type { RunView } from "@avazal/schema/agents/runs/run";
import type { Transcript } from "@avazal/schema/agents/runs/transcript";
import type { MessageAmbient, RelatedLink } from "@avazal/schema/ambient/api";
import type { EffectReceipt } from "@avazal/schema/ambient/effects";
import {
  ambientPill,
  runPhase,
  runResult,
  withoutLink,
} from "@/ambient/ambient-pill";

const link = (id: string): RelatedLink =>
  ({
    id: `blnk_${id}`,
    kind: "about",
    basis: "issue_key",
    target: { _tag: "LinearIssue", identifier: "DATA-412" },
  }) as unknown as RelatedLink;

const ambient = (
  links: readonly RelatedLink[],
  effects: readonly EffectReceipt[] = []
): MessageAmbient => ({
  message: { source: "chat", conversationId: "C1", id: "m1" },
  verdict: null,
  links,
  effects,
});

const receipt = (
  linkId: string,
  undone = false,
  tag: "AddLink" | "Remind" = "AddLink"
): EffectReceipt =>
  ({
    id: `arcp_${linkId}`,
    effect:
      tag === "AddLink"
        ? { _tag: "AddLink", linkId: `blnk_${linkId}` }
        : { _tag: "Remind" },
    at: new Date(0),
    ...(undone ? { undoneAt: new Date(1) } : {}),
  }) as unknown as EffectReceipt;

const run = (id: string, state: RunState, at = 0): RunView =>
  ({
    id: `arun_${id}`,
    state,
    title: `Run ${id}`,
    createdAt: new Date(at),
  }) as unknown as RunView;

describe("ambientPill", () => {
  test("a message with nothing ambient has no pill", () => {
    expect(ambientPill(undefined, [])).toBeNull();
    expect(ambientPill(ambient([]), [])).toBeNull();
  });

  test("a plain link shows the first link with Unlink", () => {
    expect(ambientPill(ambient([link("a"), link("b")]), [])).toEqual({
      _tag: "Link",
      link: link("a"),
      undo: { _tag: "Unlink", linkId: link("a").id },
    });
  });

  test("a link Avazal wrote undoes through its receipt", () => {
    const pill = ambientPill(ambient([link("a")], [receipt("a")]), []);
    expect(pill?._tag === "Link" && pill.undo).toEqual({
      _tag: "Undo",
      linkId: link("a").id,
      receiptId: receipt("a").id,
    });
  });

  test("an undone or unrelated receipt falls back to Unlink", () => {
    for (const effects of [
      [receipt("a", true)],
      [receipt("a", false, "Remind")],
    ]) {
      const pill = ambientPill(ambient([link("a")], effects), []);
      expect(pill?._tag === "Link" && pill.undo._tag).toBe("Unlink");
    }
  });

  test("a trigger run takes the pill over a link", () => {
    expect(ambientPill(ambient([link("a")]), [run("r", "working")])).toEqual({
      _tag: "Run",
      run: run("r", "working"),
    });
  });

  test("the latest shown trigger run wins", () => {
    const pill = ambientPill(undefined, [
      run("old", "failed", 1),
      run("new", "done", 2),
      run("gone", "cancelled", 3),
    ]);
    expect(pill?._tag === "Run" && pill.run.id).toBe(run("new", "done").id);
  });

  test("a cancelled or undone run gives the pill back to the link", () => {
    const pill = ambientPill(ambient([link("a")]), [
      run("c", "cancelled"),
      run("u", "undone"),
    ]);
    expect(pill?._tag).toBe("Link");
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

test("withoutLink drops only the undone link", () => {
  expect(
    withoutLink(ambient([link("a"), link("b")]), link("a").id).links
  ).toEqual([link("b")]);
});
