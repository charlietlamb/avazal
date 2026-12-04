import { expect, type Page, test } from "@playwright/test";
import {
  CHAT_STATE,
  chatSidebar,
  message,
  openChat,
  prepareChat,
  sidebarLink,
} from "../chat";
import {
  disconnectSlackOf,
  linkSlack,
  SLACK_CONTROL,
  slackWorkspaceId,
} from "../slack";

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

const PHOTO = "https://avatars.slack-edge.com/2026-10-23/1239_ba81f5ce";
const PHOTO_SIZES = [72, 192, 512, 1024] as const;
const PHOTO_WIDTH = /_(\d+)\.png$/;

const servePhotos = async (page: Page) => {
  await page.route(`${PHOTO}_*.png`, (route) => {
    const width = PHOTO_WIDTH.exec(route.request().url())?.[1] ?? "1";
    return route.fulfill({
      contentType: "image/svg+xml",
      body: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${width}"><rect width="100%" height="100%" fill="#7a8"/></svg>`,
    });
  });
  await page.route("**/v1/chat/workspaces/*/members/U0MAYA", async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    await route.fulfill({
      response,
      json: {
        ...body,
        member: {
          ...body.member,
          avatarUrl: `${PHOTO}_192.png`,
          avatarImages: PHOTO_SIZES.map((width) => ({
            url: `${PHOTO}_${width}.png`,
            width,
          })),
        },
      },
    });
  });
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

test.describe("at 2x", () => {
  test.use({ deviceScaleFactor: 2 });

  test("the profile photo is sharp on a Retina display", async ({ page }) => {
    await servePhotos(page);
    await openGeneral(page);
    await message(page, VENUE)
      .getByRole("link", { name: "@Maya Chen" })
      .click();
    await expectProfile(page, "U0MAYA", "Maya Chen");
    const photo = profile(page).locator(`img[src^="${PHOTO}"]`);
    await expect(photo).toBeVisible();
    const { natural, shown } = await photo.evaluate(
      (image: HTMLImageElement) => ({
        natural: image.naturalWidth,
        shown: image.getBoundingClientRect().width,
      })
    );
    expect(shown).toBeGreaterThan(200);
    expect(natural).toBeGreaterThanOrEqual(shown * 2);
  });
});

test("a profile photo shows instead of initials while it loads", async ({
  page,
}) => {
  let release: () => void = () => undefined;
  const hold = async () => {
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(`${PHOTO}_*.png`, async (route) => {
      await gate;
      await route.fallback().catch(() => undefined);
    });
  };
  await servePhotos(page);
  const pane = profile(page);
  const photo = pane.locator(`img[src^="${PHOTO}"]`);
  const expectPhotoWhileLoading = async (shot: string) => {
    await expect(pane.locator("[aria-busy]")).toHaveCount(0);
    await expect(photo).toBeAttached();
    await expect(pane.getByText("M", { exact: true })).toHaveCount(0);
    await page.screenshot({ path: test.info().outputPath(shot) });
    release();
    await expect(photo).toBeVisible();
    expect(
      await photo.evaluate((image: HTMLImageElement) => image.naturalWidth)
    ).toBeGreaterThan(0);
  };
  try {
    await openGeneral(page);
    await hold();
    await message(page, VENUE)
      .getByRole("link", { name: "@Maya Chen" })
      .click();
    await expectProfile(page, "U0MAYA", "Maya Chen");
    await expectPhotoWhileLoading("opened.png");
    await hold();
    await page.reload();
    await expectProfile(page, "U0MAYA", "Maya Chen");
    await expectPhotoWhileLoading("reloaded.png");
  } finally {
    release();
  }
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

test("the mention handle exposes its format instructions", async ({ page }) => {
  test.skip(SLACK_CONTROL === undefined, "needs the Slack fake");
  await linkSlack(page);
  try {
    const workspace = await slackWorkspaceId(page);
    await page.goto(`/w/chat?workspace=${workspace}&view=directory&dir=groups`);
    await page.getByRole("button", { name: "Create user group" }).click();
    const dialog = page.getByRole("dialog", { name: "Create user group" });
    const handle = dialog.getByRole("textbox", { name: "Mention handle" });
    await expect(handle).toHaveAccessibleDescription(
      "Use lowercase letters, numbers, hyphens or underscores."
    );
    await dialog.screenshot({
      animations: "disabled",
      path: test.info().outputPath("mention-handle.png"),
    });
  } finally {
    await disconnectSlackOf(page);
  }
});
