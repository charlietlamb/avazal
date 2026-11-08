import { describe, expect, test } from "bun:test";
import { DraftId, SmartLabelId, type ThreadRow } from "@avazal/schema/mail/ai";
import { INVESTORS } from "@/components/dev/settings/label-fixtures";
import { rowChip, waitingElapsed, waitingTone } from "@/mail/list/row-chip";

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
  labels: [],
  ...overrides,
});

const draft = (status: "Ready" | "Stale", gaps = 0) => ({
  id: DraftId.make("mdrf_1"),
  status,
  gaps,
  preview: "",
});

const waiting = (hoursAgo: number, typicalReplyHours: number | null) => ({
  since: new Date(NOW.getTime() - hoursAgo * 3_600_000),
  typicalReplyHours,
});

const ALL = { tab: "all" } as const;
const labels = [INVESTORS];

describe("rowChip in list views", () => {
  test("drafts, waiting, then the first label, in that order", () => {
    expect(
      [
        row({ draft: draft("Ready", 1) }),
        row({ draft: draft("Ready") }),
        row({
          draft: draft("Ready"),
          waiting: waiting(30, 24),
          tab: "waiting",
        }),
        row({ draft: draft("Stale") }),
        row({ waiting: waiting(30, 24), tab: "waiting" }),
        row({ labels: [INVESTORS.id] }),
        row({}),
      ].map((thread) => rowChip(thread, ALL, labels, NOW))
    ).toEqual([
      { label: "1 gap", tone: "neutral" },
      { label: "Draft ready", tone: "ai" },
      { label: "Follow-up ready", tone: "ai" },
      { label: "Out of date", tone: "neutral" },
      { label: "Waiting 1d", tone: "waiting" },
      { label: "Investors", tone: "neutral" },
      null,
    ]);
  });

  test("a label view hides its own label", () => {
    expect(
      rowChip(
        row({ labels: [INVESTORS.id] }),
        { label: SmartLabelId.make(INVESTORS.id) },
        labels,
        NOW
      )
    ).toBeNull();
  });
});

describe("rowChip in the Drafts and Waiting views", () => {
  test("Drafts names the draft state, Waiting names the follow-up or the usual pace", () => {
    expect([
      rowChip(
        row({ draft: draft("Ready", 1) }),
        { folder: "drafts" },
        labels,
        NOW
      ),
      rowChip(
        row({ draft: draft("Ready") }),
        { folder: "drafts" },
        labels,
        NOW
      ),
      rowChip(
        row({ waiting: waiting(24, 48), tab: "waiting" }),
        { tab: "waiting" },
        labels,
        NOW
      ),
      rowChip(
        row({ waiting: waiting(3, null), tab: "waiting" }),
        { tab: "waiting" },
        labels,
        NOW
      ),
    ]).toEqual([
      { label: "1 gap", tone: "attention" },
      { label: "Ready", tone: "ai" },
      { label: "Usually 2 days", tone: "neutral" },
      null,
    ]);
  });

  test("elapsed time reads in hours under a day, and overdue is past twice the usual pace", () => {
    const fresh = row({ waiting: waiting(3, null), tab: "waiting" });
    const late = row({ waiting: waiting(5 * 24, 24), tab: "waiting" });
    expect([
      waitingElapsed(fresh, NOW),
      waitingElapsed(late, NOW),
      waitingTone(fresh, NOW),
      waitingTone(late, NOW),
    ]).toEqual(["3 hours", "5 days", "plain", "attention"]);
  });
});
