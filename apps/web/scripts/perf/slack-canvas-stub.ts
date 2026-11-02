import type { BrowserContext } from "@playwright/test";

const SLACK_MS = Number(process.env.PERF_SLACK_MS ?? 800);
const DOCUMENT_ID = "doc_perf_pilot_plan";

const MARKDOWN = [
  "# Northwind pilot plan",
  "A six-week pilot moving Northwind from seat-based invoices to credit-based usage billing, with a dashboard their finance team can reconcile against.",
  "## Launch checklist",
  "- [x] Agree credit rate card with Northwind finance",
  "- [x] Ship invoice layout v3 to staging",
  "- [ ] Pilot dashboard shows credits with a dollar total",
  "- [ ] First credit-based invoice in the November run",
  "## Milestones",
  "| Milestone | Owner | Date |",
  "| --- | --- | --- |",
  "| Rate card signed | Daniel Ortiz | 14 Oct |",
  "| Dashboard beta | Maya Chen | 31 Oct |",
  "| First credit invoice | Priya Raman | 3 Nov |",
].join("\n\n");

const document = {
  node: {
    id: DOCUMENT_ID,
    parentId: null,
    name: "Northwind pilot plan",
    kind: "file",
    revisionId: "drev_perf_pilot_plan",
    version: 1,
    updatedAt: "2026-11-01T00:00:00.000Z",
  },
  markdown: MARKDOWN,
  draft: null,
  source: {
    provider: "slack",
    remoteId: "F0PILOTPLAN",
    url: null,
    canWrite: true,
  },
};

const afterSlack = () =>
  new Promise((resolve) => {
    setTimeout(resolve, SLACK_MS);
  });

export const stubSlackCanvas = async (context: BrowserContext) => {
  await context.route("**/v1/documents/slack/connect", async (route) => {
    await afterSlack();
    await route.fulfill({ json: document });
  });
  await context.route(`**/v1/documents/${DOCUMENT_ID}`, async (route) => {
    await afterSlack();
    await route.fulfill({ json: document });
  });
};
