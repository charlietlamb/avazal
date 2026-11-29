import { describe, expect, test } from "bun:test";
import { AgentRunId } from "@avazal/schema/agents/runs/ids";
import type { TrackingView } from "@avazal/schema/assistant/tracking";
import { DateTime } from "effect";
import { trackingPill } from "@/components/chat/message/ambient/tracking-pill-state";

const runId = AgentRunId.make("arun_1");
const pull = {
  url: "https://github.com/acme/app/pull/1284",
  number: 1284,
  repo: "acme/app",
  merged: false,
};
const row = (overrides: Partial<TrackingView> = {}): TrackingView => ({
  ref: { source: "chat", conversationId: "chcv_support", id: "1.0" },
  stage: "claimed",
  ownerName: "Priya Raman",
  working: false,
  ...overrides,
});
const pending = { draftId: "drf_1" };
const sent = { draftId: "drf_1", sentAt: DateTime.unsafeMake(0) };

describe("trackingPill", () => {
  test("an open ask has no tracking pill", () => {
    expect(trackingPill(row({ stage: "open" }), false)).toBeNull();
  });

  test("the pill follows claim → run → PR → merged → told", () => {
    const steps: readonly TrackingView[] = [
      row(),
      row({ working: true, runId }),
      row({ runId, pullRequest: pull }),
      row({ stage: "shipped", pullRequest: { ...pull, merged: true } }),
      row({ stage: "told", pullRequest: { ...pull, merged: true } }),
    ];
    expect(steps.map((step) => trackingPill(step, false))).toEqual([
      { kind: "claimed", label: "Claimed · Priya", href: null },
      { kind: "working", runId },
      { kind: "claimed", label: "PR #1284", href: pull.url },
      { kind: "shipped", label: "PR #1284 · merged", href: pull.url },
      { kind: "told", label: "PR #1284 · told", href: pull.url },
    ]);
  });

  test("a claim with no owner name or a run with no id still reads Claimed", () => {
    expect(trackingPill(row({ ownerName: undefined }), false)).toEqual({
      kind: "claimed",
      label: "Claimed",
      href: null,
    });
    expect(trackingPill(row({ working: true }), false)).toMatchObject({
      kind: "claimed",
    });
  });

  test("an issue-linked ask names the issue, and one with neither names the stage", () => {
    const issue = { identifier: "ENG-123" };
    expect(trackingPill(row({ stage: "shipped", issue }), false)).toEqual({
      kind: "shipped",
      label: "ENG-123 · done",
      href: null,
    });
    expect(trackingPill(row({ stage: "told", issue }), false)).toMatchObject({
      label: "ENG-123 · told",
    });
    expect(trackingPill(row({ stage: "shipped" }), false)).toMatchObject({
      label: "Shipped",
    });
    expect(trackingPill(row({ stage: "told" }), false)).toMatchObject({
      label: "Told",
    });
    expect(trackingPill(row({ stage: "done" }), false)).toMatchObject({
      kind: "done",
      label: "Done",
    });
  });

  test("Draft waiting only when the viewer owns the ask, a draft is unsent and they're typing their own", () => {
    const shipped = row({
      stage: "shipped",
      pullRequest: { ...pull, merged: true },
      mine: true,
      draft: pending,
    });
    expect(trackingPill(shipped, true)).toEqual({
      kind: "waiting",
      label: "Draft waiting",
      href: null,
    });
    expect(trackingPill(shipped, false)).toMatchObject({ kind: "shipped" });
    expect(trackingPill({ ...shipped, mine: false }, true)).toMatchObject({
      kind: "shipped",
    });
    expect(
      trackingPill({ ...shipped, stage: "told", draft: sent }, true)
    ).toMatchObject({ kind: "told" });
  });
});
