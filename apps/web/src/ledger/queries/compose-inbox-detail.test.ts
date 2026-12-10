import { expect, test } from "bun:test";
import type { ServerOutput } from "@/ledger/api/contract/server-operations";
import { composeInboxDetail } from "@/ledger/queries/compose-inbox-detail";

type Detail = ServerOutput<"inbox.get">;

const charlie = "linear:user:charlie";

const moved = {
  id: "evt_moved",
  seq: 2,
  actor: charlie,
  type: "linear.issue.moved",
  subject: "linear:ATMN-76",
  title: "Investigate support for 200+ billing control usage limits",
  occurredAt: "2026-12-10T10:48:15.135Z",
  refs: [],
  data: { state: "In Progress" },
};

const detail = (own: boolean, reason = "mention") =>
  ({
    item: {
      ask: "ask_atmn76",
      kind: "decide",
      reason,
      action: "inProgressIssue",
      stage: "needsYou",
      shownAs: "decide",
      title: moved.title,
      asker: { actor: charlie },
      cause: { _tag: "asked", event: moved },
      place: { source: "linear", name: "ATMN-76" },
      exit: "review",
      lastAskedAt: moved.occurredAt,
      unread: false,
      ...(own ? { own: true } : {}),
    },
    thread: [moved],
    files: [],
  }) as unknown as Detail;

test("only someone else's ask is drawn as asking you", () => {
  expect(composeInboxDetail(detail(false), undefined, new Map()).askId).toBe(
    moved.id
  );
  expect(
    composeInboxDetail(detail(true), undefined, new Map()).askId
  ).toBeUndefined();
});

test("an assigned issue or open PR draws its event, never asking you", () => {
  for (const reason of ["issue", "pr"]) {
    expect(
      composeInboxDetail(detail(false, reason), undefined, new Map()).askId
    ).toBeUndefined();
  }
});
