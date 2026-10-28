import { expect, type Page, test } from "@playwright/test";
import {
  CHAT_STATE,
  chatSidebar,
  message,
  openChat,
  prepareChat,
  sidebarLink,
} from "../chat";

const HYDRATED_MS = 1000;
const VENUE = "can you book the venue in";

test.use({ storageState: CHAT_STATE });

test.beforeAll(async ({ browser }) => {
  await prepareChat(browser);
});

const profile = (page: Page) =>
  page.getByRole("complementary", { name: "Profile" });

const openGeneral = async (page: Page) => {
  await openChat(page);
  await sidebarLink(page, "general").click();
  await expect(message(page, VENUE)).toBeVisible();
  await page.waitForTimeout(HYDRATED_MS);
};

const expectProfile = async (page: Page, memberId: string, name: string) => {
  await expect(page).toHaveURL(new RegExp(`profile=${memberId}`));
  await expect(profile(page)).toContainText(name);
};

test("a mention opens that person's profile", async ({ page }) => {
  await openGeneral(page);
  await message(page, VENUE).getByRole("link", { name: "@Maya Chen" }).click();
  await expectProfile(page, "U0MAYA", "Maya Chen");
  await expect(profile(page)).toContainText("Design lead");
});

test("an author's name and avatar open their profile", async ({ page }) => {
  await openGeneral(page);
  const post = message(page, VENUE);
  await post.locator("[data-member-link=U0TOM]").nth(1).click();
  await expectProfile(page, "U0TOM", "Tom Becker");
  await openGeneral(page);
  await message(page, VENUE)
    .getByRole("link", { name: "Open Tom Becker's profile" })
    .click();
  await expectProfile(page, "U0TOM", "Tom Becker");
});

test("a system row's person opens a profile with their org", async ({
  page,
}) => {
  await openGeneral(page);
  const row = page.locator("[data-member-link=U0ANA]").first();
  await expect(row).toContainText("Ana Ruiz");
  await row.click();
  await expectProfile(page, "U0ANA", "Ana Ruiz");
  await expect(profile(page).locator("[data-profile-badges]")).toContainText(
    "Northwind"
  );
});

test("a channel mention opens the channel", async ({ page }) => {
  await openGeneral(page);
  await message(page, VENUE).getByRole("link", { name: "#design" }).click();
  await expect(
    page.getByRole("textbox", { name: "Message #design" })
  ).toBeVisible();
});

test("a user group mention lists its members, each opening a profile", async ({
  page,
}) => {
  await openGeneral(page);
  await message(page, VENUE)
    .getByRole("button", { name: "@design-team" })
    .click();
  const list = page.getByRole("dialog");
  await expect(list).toContainText("@design-team · 3 members");
  for (const name of ["Maya Chen", "Priya Raman", "Charlie Lamb"]) {
    await expect(list.getByRole("link", { name })).toBeVisible();
  }
  await list.getByRole("link", { name: "Priya Raman" }).click();
  await expectProfile(page, "U0PRIYA", "Priya Raman");
});

test("no conversation in the seeded data shows Unknown", async ({ page }) => {
  await openChat(page);
  const names = await chatSidebar(page)
    .locator("a[href*='conversation=']")
    .allInnerTexts();
  expect(names.length).toBeGreaterThan(0);
  for (const href of await chatSidebar(page)
    .locator("a[href*='conversation=']")
    .evaluateAll((links) =>
      links.map((link) => link.getAttribute("href") ?? "")
    )) {
    await page.goto(href);
    await expect(page.getByRole("article").first()).toBeVisible();
    await expect(page.locator("main, body").first()).not.toContainText(
      "Unknown"
    );
  }
});
