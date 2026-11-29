import type { Page } from "@playwright/test";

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

const BODY = Buffer.from(JSON.stringify(document)).toString("base64");

/* Intercepts over CDP rather than page.route, which turns Chromium's HTTP cache off and makes every warm load refetch its scripts. */
export const stubSlackCanvas = async (page: Page) => {
  const cdp = await page.context().newCDPSession(page);
  cdp.on("Fetch.requestPaused", ({ requestId }) => {
    afterSlack()
      .then(() =>
        cdp.send("Fetch.fulfillRequest", {
          requestId,
          responseCode: 200,
          responseHeaders: [
            { name: "content-type", value: "application/json" },
          ],
          body: BODY,
        })
      )
      .catch(() => undefined);
  });
  await cdp.send("Fetch.enable", {
    patterns: [
      { urlPattern: "*/v1/documents/slack/connect" },
      { urlPattern: `*/v1/documents/${DOCUMENT_ID}` },
    ],
  });
};
