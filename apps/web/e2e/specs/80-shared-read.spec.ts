import { expect, type Page, test } from "@playwright/test";
import { CHAT_STATE } from "../chat";
import { settle } from "../layout-shift";
import { SHOTS, shot, THEMES, themed } from "./75-shared-seed";

const DOC_ID = "doc_F0CANVAS";
const RUN_ID = "arun_R0EXPORT";
const SIGNED_OUT = { cookies: [], origins: [] };
const FILES_URL = /\/files\?.*document=doc_F0CANVAS/;
const AGENTS_URL = /\/agents\?.*run=arun_R0EXPORT/;
const FROM_DOC = /from=doc_F0CANVAS/;
const RUN_META = /^Run by Priya Raman · .+ · 2m$/;
const DOC_META =
  /^Charlie Lamb · Edited 2 hours ago · Snapshot from \d{1,2}:\d{2} [AP]M$/;
const UNEDITED_META = /^Charlie Lamb · Snapshot from \d{1,2}:\d{2} [AP]M$/;

const place = {
  conversationId: "chcv_support",
  conversationName: "mintlify-billing",
  conversationKind: "channel",
  workspaceId: "chws_autumn",
  workspaceName: "Autumn",
  sharerName: "Charlie Lamb",
};

const minutesAgo = (minutes: number) =>
  new Date(Date.now() - minutes * 60_000).toISOString();

const DOC = {
  ...place,
  _tag: "Doc",
  fileId: "F0CANVAS",
  title: "Mintlify rollout plan",
  authorName: "Charlie Lamb",
  editedAt: minutesAgo(120),
  snapshotAt: minutesAgo(5),
  blocks: [
    {
      _tag: "Paragraph",
      text: "Mintlify moves their billing onto Autumn on Dec 8. This doc tracks who owns each step and what we promised their team.",
    },
    { _tag: "Heading", text: "Before cutover" },
    {
      _tag: "Paragraph",
      text: "Exports over 10,000 rows have to land before Friday's billing run. Priya owns the fix and the backfill.",
    },
    {
      _tag: "Check",
      text: "Send Mintlify the idempotency key docs",
      checked: true,
    },
    { _tag: "Check", text: "Prorate seats added mid-cycle", checked: false },
    {
      _tag: "Check",
      text: "Set up SSO for Mintlify's workspace",
      checked: false,
    },
  ],
};

const PENDING_DOC = {
  state: "pending",
  kind: "doc",
  workspaceName: "Autumn",
  sharerName: "Charlie Lamb",
  source: { _tag: "Channel", name: "mintlify-billing" },
};

const RUN = {
  ...place,
  _tag: "Run",
  id: RUN_ID,
  title: "Why CSV exports stop at 9,998 rows",
  agentName: "Avazal",
  runBy: "Priya Raman",
  state: "done",
  startedAt: "2026-11-29T10:21:00.000Z",
  endedAt: "2026-11-29T10:23:14.000Z",
  prompt:
    "Lena says exports over 10,000 rows stop at row 9,998 since Tuesday. Find out why before Friday's billing run.",
  steps: [
    { label: "Searched #support and Lena's thread", detail: "14 messages" },
    { label: "Read the export job's logs", detail: "Tue 09:12 – now" },
    { label: "Compared Tuesday's deploy", detail: "DATA-415" },
  ],
  answer: [
    "Tuesday's deploy capped export pages at 10,000 rows, and the header and footer rows count toward the cap, so the file ends at row 9,998.",
    "Raising the page size or streaming the rest fixes it. Priya owns the fix in DATA-415, due Thursday.",
  ],
};

type Viewer = { readonly _tag: "Link" } | { readonly _tag: "Member" };

const LINK: Viewer = { _tag: "Link" };

const serve = async (
  page: Page,
  id: string,
  body: object,
  viewer: Viewer = LINK
) => {
  await page.route(`**/v1/shared/objects/${id}`, (route) =>
    route.fulfill({ json: { ...body, viewer } })
  );
  await page.route(`**/v1/shared/objects/${id}/events`, (route) =>
    route.fulfill({ contentType: "text/event-stream", body: "" })
  );
};

const open = async (page: Page, id: string, design: string) => {
  await page.goto(`/o/${id}`);
  await expect(page.locator(`[data-design="${design}"]`)).toBeVisible();
  await settle(page);
};

test.use({ viewport: { width: 1440, height: 900 } });

test.describe("signed out, anyone with the link", () => {
  test.use({ storageState: SIGNED_OUT });

  test("a shared canvas reads in full with its checklist, and nothing opens the app", async ({
    page,
  }) => {
    await serve(page, DOC_ID, DOC);
    await open(page, DOC_ID, "shared-doc");
    const doc = page.locator('[data-design="shared-doc"]');
    await expect(
      doc.getByRole("heading", { name: "Mintlify rollout plan" })
    ).toBeVisible();
    await expect(doc.getByText(DOC_META)).toBeVisible();
    await expect(
      doc.getByRole("heading", { name: "Before cutover" })
    ).toBeVisible();
    await expect(doc.getByRole("listitem")).toHaveCount(3);
    await expect(
      doc.getByRole("img", { name: "Done", exact: true })
    ).toHaveCount(1);
    await expect(doc.getByRole("img", { name: "Not done" })).toHaveCount(2);
    const bar = page.locator('[data-design="shared-link-bar"]');
    await expect(bar).toContainText("Shared by Charlie Lamb");
    await expect(
      bar.getByRole("button", { name: "Continue with Slack to edit" })
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Open in Avazal" })
    ).toHaveCount(0);
    await expect(
      page
        .locator('[data-design="shared-pull-line"]')
        .getByRole("link", { name: "Request access" })
    ).toHaveAttribute("href", FROM_DOC);
    await expect(page).toHaveURL(`/o/${DOC_ID}`);
  });

  test("a canvas Slack never stamped as edited shows only its author and snapshot", async ({
    page,
  }) => {
    await serve(page, DOC_ID, { ...DOC, editedAt: null });
    await open(page, DOC_ID, "shared-doc");
    await expect(
      page.locator('[data-design="shared-doc"]').getByText(UNEDITED_META)
    ).toBeVisible();
  });

  test("a canvas without a snapshot says it is being prepared, then opens when it lands", async ({
    page,
  }) => {
    let ready = false;
    await page.route(`**/v1/shared/objects/${DOC_ID}`, (route) =>
      route.fulfill({
        json: ready ? { ...DOC, viewer: LINK } : PENDING_DOC,
      })
    );
    await page.route(`**/v1/shared/objects/${DOC_ID}/events`, (route) =>
      route.fulfill({ contentType: "text/event-stream", body: "" })
    );
    await page.goto(`/o/${DOC_ID}`);
    await expect(
      page.getByRole("heading", { name: "This doc is being prepared" })
    ).toBeVisible();
    await expect(
      page.getByText(
        "Charlie Lamb shared a doc from #mintlify-billing at Autumn."
      )
    ).toBeVisible();
    ready = true;
    await expect(page.locator('[data-design="shared-doc"]')).toBeVisible({
      timeout: 10_000,
    });
    await expect(page).toHaveURL(`/o/${DOC_ID}`);
  });

  test("a shared run shows the question, the steps and the answer", async ({
    page,
  }) => {
    await serve(page, RUN_ID, RUN);
    await open(page, RUN_ID, "shared-run");
    const run = page.locator('[data-design="shared-run"]');
    await expect(run.getByText(RUN_META)).toBeVisible();
    await expect(run.locator('[data-run-status="done"]')).toHaveText("Done");
    await expect(run.getByText(RUN.prompt)).toBeVisible();
    await expect(
      run.getByRole("list", { name: "Steps" }).getByRole("listitem")
    ).toHaveCount(3);
    await expect(run.getByText("DATA-415", { exact: true })).toBeVisible();
    for (const paragraph of RUN.answer) {
      await expect(run.getByText(paragraph)).toBeVisible();
    }
    await expect(
      page.getByRole("button", { name: "Continue with Slack to follow up" })
    ).toBeVisible();
  });

  test("a revoked canvas link falls back to the app instead of a dead page", async ({
    page,
  }) => {
    await page.route(`**/v1/shared/objects/${DOC_ID}`, (route) =>
      route.fulfill({ json: { state: "gone" } })
    );
    await page.goto(`/o/${DOC_ID}`);
    await expect(page).not.toHaveURL(`/o/${DOC_ID}`);
    await expect(page.locator('[data-design="shared-doc"]')).toHaveCount(0);
  });

  for (const theme of THEMES) {
    test(`screenshot: shared canvas, ${theme}`, async ({ page }) => {
      test.skip(SHOTS === undefined, "set SHARED_PAGES_SHOTS=<dir> to capture");
      await themed(page, theme);
      await serve(page, DOC_ID, DOC);
      await open(page, DOC_ID, "shared-doc");
      await shot(page, `shared-canvas-${theme}`);
    });

    test(`screenshot: canvas being prepared, ${theme}`, async ({ page }) => {
      test.skip(SHOTS === undefined, "set SHARED_PAGES_SHOTS=<dir> to capture");
      await themed(page, theme);
      await page.route(`**/v1/shared/objects/${DOC_ID}`, (route) =>
        route.fulfill({ json: PENDING_DOC })
      );
      await page.goto(`/o/${DOC_ID}`);
      await expect(
        page.getByRole("heading", { name: "This doc is being prepared" })
      ).toBeVisible();
      await settle(page);
      await shot(page, `shared-canvas-pending-${theme}`);
    });

    test(`screenshot: shared run, ${theme}`, async ({ page }) => {
      test.skip(SHOTS === undefined, "set SHARED_PAGES_SHOTS=<dir> to capture");
      await themed(page, theme);
      await serve(page, RUN_ID, RUN);
      await open(page, RUN_ID, "shared-run");
      await shot(page, `shared-run-${theme}`);
    });
  }
});

test.describe("signed in member", () => {
  test.use({ storageState: CHAT_STATE });

  test("a member opening a canvas link lands in Files", async ({ page }) => {
    await serve(page, DOC_ID, DOC, { _tag: "Member" });
    await page.goto(`/o/${DOC_ID}`);
    await expect(page).toHaveURL(FILES_URL);
  });

  test("a member opening a run link lands in Agents", async ({ page }) => {
    await serve(page, RUN_ID, RUN, { _tag: "Member" });
    await page.goto(`/o/${RUN_ID}`);
    await expect(page).toHaveURL(AGENTS_URL);
  });
});
