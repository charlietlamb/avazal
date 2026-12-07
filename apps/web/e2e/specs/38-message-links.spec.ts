import { COMPANY } from "@avazal/fixtures/story";
import { expect, test } from "@playwright/test";
import {
  CHAT_STATE,
  message,
  openChat,
  prepareChat,
  sidebarLink,
  threadPane,
} from "../chat";

const MESSAGE_PARAM = /message=/;
const SITE_PREVIEW = `${COMPANY.name}: Billing infrastructure for AI startups`;
const COPY_LINK_ROW = /^Copy link\s*L$/;
const OPEN_LINK_ROW = /^Open link\s*O$/;

test.use({ storageState: CHAT_STATE });
test.beforeAll(async ({ browser }) => prepareChat(browser));

test("message permalink loads surrounding history without a navigation banner", async ({
  page,
}) => {
  await openChat(page);
  const href = await sidebarLink(page, "design").getAttribute("href");
  expect(href).not.toBeNull();
  await page.goto(href ?? "/w/chat");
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
  const target = page.locator("[data-linked-message] [data-message]");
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

test("a link to a thread reply opens its thread on that reply", async ({
  page,
}) => {
  await openChat(page);
  await sidebarLink(page, "design").click();
  await message(page, "Northwind signed page is live")
    .getByRole("link", { name: "3 replies" })
    .click();
  const pane = threadPane(page);
  const reply = message(pane, "Copy on the hero needs one more pass");
  await expect(reply).toBeVisible();
  const replyId = await reply.getAttribute("data-message");
  expect(replyId).not.toBeNull();
  const rootId = await message(
    pane,
    "Northwind signed page is live"
  ).getAttribute("data-message");
  const conversation = new URL(page.url()).searchParams.get("conversation");
  expect(rootId).not.toBeNull();
  expect(conversation).not.toBeNull();
  await page.goto(
    `/w/chat?${new URLSearchParams({ conversation: conversation ?? "", message: replyId ?? "" })}`
  );
  const param = (url: URL, name: string) =>
    url.searchParams.get(name)?.replaceAll('"', "");
  await expect(page).toHaveURL(
    (next) =>
      param(next, "thread") === rootId && param(next, "message") === replyId
  );
  const target = pane.locator("[data-linked-message] [data-message]");
  await expect(target).toHaveAttribute("data-message", replyId ?? "");
  await expect(target).toBeInViewport();
  await expect(
    page.locator(`[data-linked-message] [data-message="${rootId}"]`)
  ).toHaveCount(1);
  await page.screenshot({ path: test.info().outputPath("thread-reply.png") });
  await expect(page.getByText("This message is unavailable")).toHaveCount(0);
});

test("a link pill or preview menu copies with L and opens with O", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await context.route(`${COMPANY.site}/**`, (route) =>
    route.fulfill({ contentType: "text/html", body: COMPANY.name })
  );
  await openChat(page);
  await sidebarLink(page, "eng").click();
  const checklist = message(page, "Release checklist");
  const menu = page.locator("[data-link-menu]");
  await checklist.getByRole("link", { name: "runbook" }).click({
    button: "right",
  });
  await expect(menu.getByRole("menuitem")).toHaveText([
    COPY_LINK_ROW,
    OPEN_LINK_ROW,
  ]);
  await page.keyboard.press("l");
  await expect(menu).toHaveCount(0);
  await expect(page.getByText("Link copied")).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    `${COMPANY.docs}/runbook`
  );
  await checklist
    .getByRole("link", { name: SITE_PREVIEW })
    .click({ button: "right" });
  const opened = context.waitForEvent("page");
  await expect(menu).toBeVisible();
  await page.keyboard.press("o");
  expect((await opened).url()).toContain(COMPANY.domain);
});
