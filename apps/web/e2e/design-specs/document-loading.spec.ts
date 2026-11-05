import { expect, type Page } from "@playwright/test";
import { test } from "../design-test";
import {
  layoutScore,
  recordShifts,
  settle,
  shiftReport,
  takeShifts,
} from "../layout-shift";
import { type Boxes, boxesOf, type Tracked } from "../transitions";

const document = {
  node: {
    id: "doc_native",
    name: "Loading parity",
    parentId: null,
    kind: "file",
    revisionId: "drev_2",
    version: 2,
    updatedAt: "2026-10-29T00:00:00.000Z",
  },
  markdown: "# Loading parity\n\nThe body of the document.",
  draft: null,
  source: null,
};

const revision = (id: string) => ({
  id,
  parentRevisionId: null,
  actorId: "user_qa",
  origin: "native",
  createdAt: "2026-10-29T10:00:00.000Z",
});

async function heldDocuments(page: Page) {
  const gate: { open: () => void; wait: Promise<void> } = {
    open: () => undefined,
    wait: Promise.resolve(),
  };
  const hold = () => {
    gate.wait = new Promise<void>((resolve) => {
      gate.open = resolve;
    });
  };
  await page.route("**/v1/documents**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/v1/documents") {
      await route.fulfill({ json: { nodes: [document.node] } });
      return;
    }
    if (route.request().method() === "GET") {
      await gate.wait;
    }
    if (path.endsWith("/history")) {
      await route.fulfill({
        json: { revisions: ["drev_2", "drev_1"].map(revision) },
      });
      return;
    }
    if (path.includes("/revisions/")) {
      await route.fulfill({
        json: { revision: revision("drev_1"), markdown: "# Older" },
      });
      return;
    }
    await route.fulfill({ json: document });
  });
  return { hold, release: () => gate.open() };
}

const expectSameBoxes = (skeleton: Boxes, loaded: Boxes) => {
  const keys = Object.keys(skeleton);
  expect(keys.length).toBeGreaterThan(0);
  for (const key of keys) {
    expect(loaded[key], `${key} keeps its box`).toEqual(skeleton[key]);
  }
};

const DOCUMENT_CHROME: readonly Tracked[] = [
  { key: "header", selector: "section:has(> [data-document-layout]) > header" },
  {
    key: "header-button",
    selector: "section:has(> [data-document-layout]) > header button",
  },
  { key: "scroll", selector: "[data-document-layout=file]" },
];

test("opening a document keeps the header and column where the skeleton put them", async ({
  page,
}) => {
  await recordShifts(page);
  const documents = await heldDocuments(page);
  documents.hold();
  await page.goto("/dev/document-sync");
  await expect(page.locator("[data-canvas-skeleton]")).toBeVisible({
    timeout: 15_000,
  });
  const skeleton = await boxesOf(page, DOCUMENT_CHROME);
  await settle(page);
  await takeShifts(page);
  documents.release();
  await expect(
    page.getByRole("textbox", { name: "Document editor" })
  ).toBeVisible({ timeout: 15_000 });
  await settle(page);
  const shifts = await takeShifts(page);
  expect(layoutScore(shifts), shiftReport(shifts)).toBe(0);
  expectSameBoxes(skeleton, await boxesOf(page, DOCUMENT_CHROME));
});

const HISTORY: readonly Tracked[] = [
  { key: "dialog", selector: "[role=dialog]" },
  { key: "row", selector: "ol[aria-label=Versions] > li:first-child" },
];

const PREVIEW: readonly Tracked[] = [
  { key: "dialog", selector: "[role=dialog]" },
  { key: "reader", selector: "[role=dialog] section > div" },
  { key: "footer", selector: "[role=dialog] footer" },
];

test("version history and a version preview load into their final boxes", async ({
  page,
}) => {
  const documents = await heldDocuments(page);
  await page.goto("/dev/document-sync");
  await expect(
    page.getByRole("textbox", { name: "Document editor" })
  ).toBeVisible({ timeout: 15_000 });
  documents.hold();
  await page.getByRole("button", { name: "More actions" }).click();
  await page.getByRole("menuitem", { name: "Version history" }).click();
  await expect(page.locator("[role=dialog] [data-skeleton]")).toBeVisible();
  const historySkeleton = await boxesOf(page, HISTORY);
  documents.release();
  const version = page.getByRole("button", { name: "Saved version" }).first();
  await expect(page.locator("[role=dialog] [data-skeleton]")).toHaveCount(0);
  expectSameBoxes(historySkeleton, await boxesOf(page, HISTORY));
  documents.hold();
  await version.click();
  await expect(page.locator("[role=dialog] [data-skeleton]")).toBeVisible();
  const previewSkeleton = await boxesOf(page, PREVIEW);
  documents.release();
  await expect(page.getByRole("heading", { name: "Older" })).toBeVisible();
  expectSameBoxes(previewSkeleton, await boxesOf(page, PREVIEW));
});
