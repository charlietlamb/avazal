import { expect, test } from "@playwright/test";
import { CHAT_STATE, prepareChat, sidebarLink } from "../chat";

const MESSAGE_PARAM = /message=/;

test.use({ storageState: CHAT_STATE });
test.beforeAll(async ({ browser }) => prepareChat(browser));

test("message permalink loads surrounding history without a navigation banner", async ({
  page,
}) => {
  await page.goto("/chat");
  const href = await sidebarLink(page, "design").getAttribute("href");
  expect(href).not.toBeNull();
  await page.goto(href ?? "/chat");
  await expect(page.locator("[data-message]").first()).toBeVisible();
  const id = await page
    .locator("[data-message]")
    .first()
    .getAttribute("data-message");
  expect(id).not.toBeNull();
  const url = new URL(page.url());
  url.searchParams.set("message", id ?? "");
  const request = page.waitForRequest(
    (req) => new URL(req.url()).searchParams.get("around") === id
  );
  await page.goto(url.toString());
  await request;
  const target = page.locator("[data-linked-message]");
  await expect(target).toHaveAttribute("data-message", id ?? "");
  await expect(target).toBeInViewport();
  await expect(page.getByText("Viewing a linked message")).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: "Back to latest messages" })
  ).toHaveCount(0);
  await sidebarLink(page, "design").click();
  await expect(page).not.toHaveURL(MESSAGE_PARAM);
  await expect(page.locator("[data-linked-message]")).toHaveCount(0);
  await expect(page.getByText("This message is unavailable.")).toHaveCount(0);
});
