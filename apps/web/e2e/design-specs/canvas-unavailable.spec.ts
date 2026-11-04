import { expect, type Page } from "@playwright/test";
import { test } from "../design-test";

type Mode = "ok" | "down" | "denied";

const STALE_MS = 15_500;
const STUCK_COPY = /while access is checked/;

async function setup(page: Page) {
  const state = { mode: "ok" as Mode, connects: 0 };
  const document = {
    node: {
      id: "doc_prd",
      name: "PRD: Contracts",
      parentId: null,
      kind: "file",
      revisionId: "drev_base",
      version: 1,
      updatedAt: "2026-11-04T00:00:00Z",
    },
    markdown: "Original",
    draft: {
      markdown: "Unpublished local edit",
      revisionId: "drev_draft1",
      baseRevisionId: "drev_base",
      generation: 1,
    },
    source: {
      provider: "slack",
      remoteId: "FPRD",
      url: "https://example.com/canvas",
      canWrite: true,
    },
  };
  await page.route("**/v1/documents**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/v1/documents/slack/connect") {
      state.connects++;
      if (state.mode === "down") {
        return route.fulfill({ status: 503, json: { error: "unavailable" } });
      }
      if (state.mode === "denied") {
        return route.fulfill({
          status: 404,
          json: { _tag: "DocumentNotFound" },
        });
      }
    }
    return route.fulfill({ json: document });
  });
  await page.goto("/dev/document-sync?source=true&tabBar=true");
  const editor = page.getByRole("textbox", { name: "Document editor" });
  await expect(editor).toBeVisible({ timeout: 20_000 });
  await expect(editor).toContainText("Unpublished local edit");
  return { state, editor };
}

const refocus = async (page: Page) => {
  await page.waitForTimeout(STALE_MS);
  await page.evaluate(() =>
    window.dispatchEvent(new Event("visibilitychange"))
  );
};

const tabActions = (page: Page) =>
  page.getByRole("toolbar", { name: "Tab actions fixture" });

const publish = (page: Page) =>
  tabActions(page).getByRole("button", {
    name: "Publish to Slack",
    exact: true,
  });

test("A canvas that fails to refresh hides Publish and recovers by itself", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const { state, editor } = await setup(page);
  await expect(publish(page)).toBeVisible();
  state.mode = "down";
  await refocus(page);
  await expect(page.getByText("Couldn't load PRD: Contracts")).toBeVisible({
    timeout: 20_000,
  });
  await expect(page.getByText(STUCK_COPY)).toHaveCount(0);
  await expect(publish(page)).toHaveCount(0);
  await expect(
    tabActions(page).getByText("Not published to Slack")
  ).toHaveCount(0);
  state.mode = "ok";
  await expect(editor).toBeVisible({ timeout: 40_000 });
  await expect(editor).toContainText("Unpublished local edit");
  await expect(publish(page)).toBeVisible();
});

test("A canvas Slack won't open says so and Try again restores it", async ({
  page,
}) => {
  test.setTimeout(90_000);
  const { state, editor } = await setup(page);
  state.mode = "denied";
  await refocus(page);
  await expect(
    page.getByText("This canvas isn't available to your Slack account")
  ).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText(STUCK_COPY)).toHaveCount(0);
  await expect(publish(page)).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Open in Slack" })).toBeVisible();
  state.mode = "ok";
  const before = state.connects;
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(editor).toBeVisible({ timeout: 20_000 });
  expect(state.connects).toBeGreaterThan(before);
  await expect(editor).toContainText("Unpublished local edit");
  await expect(publish(page)).toBeVisible();
});
