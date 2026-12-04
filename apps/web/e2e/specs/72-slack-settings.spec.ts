import { ChatPreferences } from "@avazal/schema/chat/messages/saved";
import { expect, type Page, test } from "@playwright/test";
import { Schema } from "effect";
import { CHAT_STATE, prepareChat } from "../chat";

const SHOTS = process.env.SLACK_SHOTS;
const THEMES = ["dark", "light"] as const;

test.use({ storageState: CHAT_STATE });
test.describe.configure({ mode: "serial" });

test.beforeAll(async ({ browser }) => {
  await prepareChat(browser);
});

const saved = async (page: Page) => {
  const response = await page.request.get("/v1/chat/preferences");
  return Schema.decodeUnknownSync(ChatPreferences)(await response.json());
};

const reactions = (page: Page) =>
  page.getByRole("table", { name: "Reactions" });

const pickEmoji = async (page: Page, trigger: string, name: string) => {
  await page.getByRole("button", { name: trigger }).click();
  await page.getByRole("textbox", { name: "Search emoji" }).fill(name);
  await page
    .getByRole("button", { name: `:${name}:` })
    .first()
    .click();
};

test("Settings → Slack lists every reaction signal off and the four verbs", async ({
  page,
}) => {
  await page.goto("/w/settings/slack");
  await expect(
    page.getByRole("heading", { name: "Slack", level: 1 })
  ).toBeVisible();
  for (const label of ["Claimed", "Working", "Shipped", "Failed", "Watching"]) {
    await expect(
      reactions(page).getByRole("switch", { name: `${label} · On` })
    ).not.toBeChecked();
  }
  for (const verb of ["Claim", "Run agent", "Watch", "Done"]) {
    await expect(
      page.getByRole("button", { name: `${verb} emoji` })
    ).toBeVisible();
  }
  await expect(
    page.getByRole("button", { name: "Default agent" })
  ).toBeVisible();
});

test("a signal switch and a verb emoji save and survive a reload", async ({
  page,
}) => {
  await page.goto("/w/settings/slack");
  const shipped = reactions(page).getByRole("switch", { name: "Shipped · On" });
  await shipped.click();
  await expect(shipped).toBeChecked();
  await pickEmoji(page, "Done emoji", "tada");

  await expect
    .poll(async () => {
      const prefs = await saved(page);
      return [
        prefs.reactionSignals.shipped.enabled,
        prefs.reactionTriggers.done,
      ];
    })
    .toEqual([true, "tada"]);

  await page.reload();
  await expect(
    reactions(page).getByRole("switch", { name: "Shipped · On" })
  ).toBeChecked();
});

test("a signal can't take an emoji a verb or another signal already uses", async ({
  page,
}) => {
  await page.goto("/w/settings/slack");
  const before = await saved(page);
  await pickEmoji(page, "Claimed emoji", "eyes");
  await expect(
    page.getByText(":eyes: is already Claim. Pick another.")
  ).toBeVisible();
  await page.getByRole("textbox", { name: "Search emoji" }).fill("rocket");
  await page.getByRole("button", { name: ":rocket:" }).first().click();
  await expect(
    page.getByText(":rocket: is already Shipped. Pick another.")
  ).toBeVisible();
  await page.keyboard.press("Escape");
  expect((await saved(page)).reactionSignals.claimed.emoji).toBe(
    before.reactionSignals.claimed.emoji
  );
});

for (const theme of THEMES) {
  test(`screenshot: ${theme}`, async ({ page }) => {
    test.skip(SHOTS === undefined, "set SLACK_SHOTS=<dir> to capture");
    await page.emulateMedia({ colorScheme: theme });
    await page.addInitScript((value) => {
      localStorage.setItem("theme", value);
    }, theme);
    await page.goto("/w/settings/slack");
    await expect(reactions(page)).toBeVisible();
    await page.screenshot({
      fullPage: true,
      path: `${SHOTS}/settings-slack-${theme}.png`,
    });
    await page.getByRole("button", { name: "Claimed emoji" }).click();
    await expect(
      page.getByRole("textbox", { name: "Search emoji" })
    ).toBeVisible();
    await page.screenshot({
      path: `${SHOTS}/settings-slack-picker-${theme}.png`,
    });
  });
}
