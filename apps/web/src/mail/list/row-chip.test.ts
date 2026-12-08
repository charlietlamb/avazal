import { describe, expect, test } from "bun:test";
import { DraftId, type ThreadRow } from "@avazal/schema/mail/ai";
import {
  MailAccountWireId,
  MailThreadWireId,
} from "@avazal/schema/mail/wire-ids";
import { rowChip } from "@/mail/list/row-chip";

const NOW = new Date("2026-10-21T09:15:00.000Z");

const row = (overrides: Partial<ThreadRow>): ThreadRow => ({
  id: MailThreadWireId.make("thr_1"),
  accountId: MailAccountWireId.make("macc_1"),
  subject: "Subject",
  snippet: "Snippet",
  from: "Ada",
  fromEmail: "ada@example.com",
  unread: false,
  lastMessageAt: NOW,
  messageCount: 1,
  tab: "needs_reply",
  ...overrides,
});

const draft = (status: "Ready" | "Stale", gaps = 0) => ({
  id: DraftId.make("mdrf_1"),
  status,
  gaps,
  preview: "",
});

const THREADS = [
  row({ draft: draft("Ready", 1) }),
  row({ draft: draft("Ready") }),
  row({ draft: draft("Stale") }),
  row({}),
];

describe("rowChip", () => {
  test("names a ready draft and an out-of-date draft, never gaps", () => {
    expect(
      THREADS.map((thread) => rowChip(thread, { tab: "needs_reply" }))
    ).toEqual(["ready", "ready", "redraft", null]);
  });

  test("counts the gaps left to fill in the Drafts folder", () => {
    expect(
      THREADS.map((thread) => rowChip(thread, { folder: "drafts" }))
    ).toEqual([{ kind: "gaps", count: 1 }, "ready", "redraft", null]);
  });

  test("shows nothing in the Sent folder", () => {
    expect(
      THREADS.map((thread) => rowChip(thread, { folder: "sent" }))
    ).toEqual([null, null, null, null]);
  });
});
