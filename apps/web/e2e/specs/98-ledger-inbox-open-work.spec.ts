import { expect, test } from "@playwright/test";
import type { AskItem } from "@/ledger/api/mock/seed/ask-builders";
import {
  askId,
  reply,
  seededEvent,
  support,
} from "@/ledger/api/mock/seed/ask-builders";
import { dan, maya } from "@/ledger/api/mock/seed/people";
import { openLedger } from "../ledger/support/ledger-page";
import { demoOnly, mockOnly } from "../ledger/support/tier";

mockOnly();
demoOnly();

const at = "2026-12-03T10:40:00Z";

const changesRequested = (number: number, title: string): AskItem => {
  const subject = `github:avazal/avazal/pull/${number}`;
  return {
    ask: askId(`openworkpr${number}`),
    kind: "decide",
    reason: "pr",
    action: "changesRequested",
    stage: "needsYou",
    shownAs: "decide",
    title,
    asker: { actor: "github:user:danokafor", person: dan.id },
    lastAskedAt: at,
    cause: {
      _tag: "asked",
      event: seededEvent(
        {
          id: `evt_openwork_pr${number}`,
          at,
          sourceId: "src_github",
          type: "github.review.changes_requested",
          actor: "github:user:danokafor",
          person: dan,
          subject,
          title,
        },
        number
      ),
    },
    place: { source: "github", name: "avazal/avazal" },
    exit: "review",
    openUrl: `https://github.com/avazal/avazal/pull/${number}`,
    unread: true,
  };
};

const linear = (
  action: "urgentIssue" | "inProgressIssue",
  number: number,
  title: string
): AskItem => {
  const issue = `ENG-${number}`;
  return {
    ask: askId(`openworkissue${number}`),
    kind: "decide",
    reason: "issue",
    action,
    stage: "needsYou",
    shownAs: "decide",
    title,
    asker: { actor: "linear:user:dan", person: dan.id },
    lastAskedAt: at,
    cause: {
      _tag: "asked",
      event: seededEvent(
        {
          id: `evt_openwork_issue${number}`,
          at,
          sourceId: "src_linear",
          type: "linear.issue.assigned",
          actor: "linear:user:dan",
          person: dan,
          subject: `linear:${issue}`,
          title,
        },
        number
      ),
    },
    place: { source: "generic", name: "Engineering" },
    exit: "review",
    openUrl: `https://linear.app/avazal/issue/${issue}`,
    unread: true,
  };
};

const ISSUE = "ENG-412";
const ISSUE_TITLE = "Acme webhook retries";

const items = [
  {
    ...reply(
      "openworkblocking",
      "Send the export before the customer call",
      at,
      maya,
      support
    ),
    action: "blocking",
  },
  changesRequested(1192, "Usage caps rollout"),
  linear("urgentIssue", 407, "Fix failed customer sync"),
  {
    ...linear("inProgressIssue", 412, ISSUE_TITLE),
    chain: { id: ISSUE, key: ISSUE, title: ISSUE_TITLE },
    place: { source: "generic", name: `linear:${ISSUE}` },
  },
] satisfies readonly AskItem[];

for (const scheme of ["light", "dark"] as const) {
  test(`open work lands in Now and Next in ${scheme}`, async ({
    page,
  }, info) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.setViewportSize({ width: 1440, height: 900 });
    await openLedger(page, "/inbox", { bulk: false, inboxItems: items });
    const section = (name: string) =>
      page
        .locator("section")
        .filter({ has: page.getByRole("heading", { name, exact: true }) })
        .last();
    const now = section("Now");
    await expect(now.getByText("is blocked on your reply")).toBeVisible();
    await expect(now.getByText("requested changes on #1192")).toBeVisible();
    await expect(now.getByText("Urgent · Assigned to you")).toBeVisible();
    const issue = section("Next").getByText("In progress · Assigned to you");
    await expect(issue).toBeVisible();
    await issue.click();
    const header = page.locator("header").filter({ hasText: ISSUE_TITLE });
    await expect(header).toBeVisible();
    await expect(
      page.getByRole("link", { name: ISSUE, exact: true })
    ).toBeVisible();
    await header.locator("..").screenshot({
      path: info.outputPath(`issue-detail-${scheme}.png`),
    });
    await expect(header.getByText(ISSUE, { exact: true })).toBeVisible();
    await page.screenshot({ path: info.outputPath(`open-work-${scheme}.png`) });
  });
}
