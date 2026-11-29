import { expect, test } from "@playwright/test";
import {
  CHAT_STATE,
  composer,
  openChat,
  prepareChat,
  sidebarLink,
} from "../chat";
import {
  growDirectory,
  LARGE_WORKSPACE,
  pasteTimed,
  pressTimed,
  prose,
  typeTimed,
  watchKeys,
} from "../composer-perf";

const MEGABYTE = 1024 * 1024;
const SLACK_MAX_MESSAGE = 40_000;
const TYPED = "the quick brown fox jumps over it";
const PRODUCTION = process.env.E2E_WEB_MODE === "production";
const KEY_BUDGET_MS = 50;
const PASTE_BUDGET_MS = 1500;
const DELETE_BUDGET_MS = 1000;

test.use({ storageState: CHAT_STATE, trace: "off" });

test.beforeAll(async ({ browser }) => {
  await prepareChat(browser);
});

test("composer stays responsive with 10k members and a 1 MB draft", async ({
  page,
}, info) => {
  test.setTimeout(300_000);
  await growDirectory(page, LARGE_WORKSPACE);
  await watchKeys(page);
  await openChat(page);
  await sidebarLink(page, "general").click();
  const input = composer(page, "Message #general");
  await input.click();
  const clear = async () => {
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.press("Backspace");
    await expect(input).toHaveText("");
  };
  const results: Record<string, unknown> = {};
  results.typeEmpty = await typeTimed(page, TYPED);
  await clear();
  await page.keyboard.type("@");
  await expect(
    page.locator("#composer-suggestions [role=option]").first()
  ).toBeVisible();
  results.typeMention = await typeTimed(page, "person99");
  await page.keyboard.press("Escape");
  await clear();
  results.pasteMentions100k = await pasteTimed(input, prose(100 * 1024, 1));
  await expect(
    input.locator("[data-token=MemberMention]").first()
  ).toBeVisible();
  await clear();
  await pasteTimed(input, prose(SLACK_MAX_MESSAGE));
  results.typeMaxMessage = await typeTimed(page, TYPED);
  await clear();
  results.paste1mb = await pasteTimed(input, prose(MEGABYTE));
  results.typeLargeDraft = await typeTimed(page, TYPED);
  results.shape = await input.evaluate((element) => ({
    children: element.childElementCount,
    depth: (() => {
      let depth = 0;
      for (
        let node: Element | null = element;
        node?.lastElementChild;
        node = node.lastElementChild
      ) {
        depth += 1;
      }
      return depth;
    })(),
  }));
  await page.keyboard.press("ControlOrMeta+a");
  results.deleteLargeDraft = await pressTimed(page, ["Backspace"]);
  console.log(`COMPOSER_PERF ${JSON.stringify(results)}`);
  await info.attach("composer-perf", {
    body: JSON.stringify(results, null, 2),
    contentType: "application/json",
  });
  if (PRODUCTION) {
    for (const key of ["typeEmpty", "typeMention", "typeMaxMessage"]) {
      const { p95 } = results[key] as { p95: number };
      expect
        .soft(p95, `${key} p95 keystroke→paint`)
        .toBeLessThan(KEY_BUDGET_MS);
    }
    const { painted } = results.paste1mb as { painted: number };
    expect.soft(painted, "1 MB paste→paint").toBeLessThan(PASTE_BUDGET_MS);
    const { max } = results.deleteLargeDraft as { max: number };
    expect
      .soft(max, "1 MB select-all delete→paint")
      .toBeLessThan(DELETE_BUDGET_MS);
  }
});
