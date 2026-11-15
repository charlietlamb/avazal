import { describe, expect, test } from "bun:test";
import { DraftId, type ThreadRow } from "@avazal/schema/mail/ai";
import { rowChip } from "@/mail/list/row-chip";

const NOW = new Date("2026-10-21T09:15:00.000Z");

const row = (overrides: Partial<ThreadRow>): ThreadRow => ({
  id: "thr_1",
  accountId: "macc_1",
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

const ALL = { tab: "all" } as const;

describe("rowChip in list views", () => {
  test("names the draft state and nothing else", () => {
    expect(
      [
        row({ draft: draft("Ready", 1) }),
        row({ draft: draft("Ready") }),
        row({ draft: draft("Stale") }),
        row({}),
      ].map((thread) => rowChip(thread, ALL))
    ).toEqual([
      { label: "1 gap", tone: "neutral" },
      { label: "Draft ready", tone: "ai" },
      { label: "Out of date", tone: "neutral" },
      null,
    ]);
  });
});

describe("rowChip in the Drafts view", () => {
  test("names the draft state", () => {
    expect([
      rowChip(row({ draft: draft("Ready", 1) }), { folder: "drafts" }),
      rowChip(row({ draft: draft("Ready") }), { folder: "drafts" }),
    ]).toEqual([
      { label: "1 gap", tone: "attention" },
      { label: "Ready", tone: "ai" },
    ]);
  });
});
