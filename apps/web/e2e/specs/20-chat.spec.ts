import { expect, test } from "@playwright/test";
import {
  CHAT_STATE,
  chatSidebar,
  composer,
  message,
  openChat,
  openNotifications,
  prepareChat,
  sidebarLink,
  threadPane,
} from "../chat";

const CONVERSATION_URL = /conversation=chcv_/;
const ALL_URL = /tab=all/;
const SHOW_UNREAD = "Show unread";
const STAMP = Date.now();
const LATER_ROW = /^Later/;
const REPLIES_URL = /\/replies(\?|$)/;
const REPLIES_DELAY_MS = 3000;
const REPLY_COUNT = /\d+ replies/;
const GENERAL_OPTION = /^general( |$)/;

test.use({ storageState: CHAT_STATE });

test.beforeAll(async ({ browser }) => {
  await prepareChat(browser);
});

test("the sidebar opens a channel with its messages", async ({ page }) => {
  await openChat(page);
  await expect(sidebarLink(page, "general")).toBeVisible();
  await expect(
    chatSidebar(page).getByRole("link", { name: "Drafts & sent" })
  ).toBeVisible();
  await sidebarLink(page, "design").click();
  await expect(page).toHaveURL(CONVERSATION_URL);
  await expect(composer(page, "Message #design")).toBeFocused();
  await expect(
    message(page, "Export script for Harbor is up. Run it against the sandbox")
  ).toBeVisible();
  await expect(message(page, "Northwind signed page is live")).toBeVisible();
  await expect(message(page, "Call notes attached")).toContainText(
    "Harbor PM — call notes.pdf"
  );
});

test("a thread opens beside the channel and takes a reply", async ({
  page,
}) => {
  await openChat(page);
  await sidebarLink(page, "design").click();
  await message(page, "Northwind signed page is live")
    .getByRole("link", { name: "3 replies" })
    .click();
  const pane = threadPane(page);
  await expect(pane).toBeVisible();
  await expect(message(pane, "Northwind signed page is live")).toBeVisible();
  await expect(
    message(pane, "Looks good. I'll wire the metrics into the dashboard today.")
  ).toBeVisible();
  await expect(
    message(pane, "Copy on the hero needs one more pass, I'll send it over.")
  ).toBeVisible();
  const reply = `Thread reply ${STAMP}`;
  const box = composer(page, "Reply…");
  await box.click();
  await box.pressSequentially(reply);
  await box.press("Enter");
  await expect(message(pane, reply)).toBeVisible();
  await page.reload();
  await expect(message(pane, reply)).toBeVisible();
  await pane.getByRole("button", { name: "Close pane" }).click();
  await expect(pane).toBeHidden();
  await expect(message(page, "Northwind signed page is live")).toBeVisible();
});

test("a reply sent while the thread is still loading lands in that thread", async ({
  page,
}) => {
  await openChat(page);
  await sidebarLink(page, "design").click();
  await page.route(REPLIES_URL, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, REPLIES_DELAY_MS));
    await route.continue();
  });
  const threadLoaded = page.waitForResponse(REPLIES_URL);
  await message(page, "Northwind signed page is live")
    .getByRole("link", { name: REPLY_COUNT })
    .click();
  const reply = `Early reply ${STAMP}`;
  const box = composer(page, "Reply…");
  await box.click();
  await page.keyboard.insertText(reply);
  const posted = page.waitForRequest(
    (request) =>
      request.method() === "POST" && request.url().endsWith("/messages")
  );
  await box.press("Enter");
  const body: { threadRootId?: string } = (await posted).postDataJSON();
  expect(body.threadRootId ?? "").not.toContain("placeholder");
  const pane = threadPane(page);
  await expect(message(pane, reply)).toBeVisible();
  await threadLoaded;
  await page.unrouteAll({ behavior: "wait" });
  await page.reload();
  await expect(message(threadPane(page), reply)).toBeVisible();
});

test("a message sent offline waits and sends once the connection is back", async ({
  page,
}) => {
  await openChat(page);
  await sidebarLink(page, "general").click();
  const text = `Offline note ${STAMP}`;
  const box = composer(page, "Message #general");
  await page.context().setOffline(true);
  await box.click();
  await page.keyboard.insertText(text);
  await box.press("Enter");
  const row = message(page, text);
  await expect(row).toContainText("Waiting for connection");
  await page.context().setOffline(false);
  await expect(row).not.toContainText("Waiting for connection");
  await expect(row.getByRole("alert")).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("article").filter({ hasText: text })).toHaveCount(
    1
  );
});

test("⌘B toggles the sidebar from the composer and the command menu", async ({
  page,
}) => {
  await openChat(page);
  await sidebarLink(page, "design").click();
  const box = composer(page, "Message #design");
  await expect(box).toBeFocused();
  const sidebar = page.locator('[data-slot="sidebar"][data-state]');
  await page.keyboard.press("ControlOrMeta+b");
  await expect(sidebar).toHaveAttribute("data-state", "collapsed");
  await expect(box).toBeFocused();
  await expect(box.locator("b, strong")).toHaveCount(0);
  await page.keyboard.press("ControlOrMeta+k");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("ControlOrMeta+b");
  await expect(sidebar).toHaveAttribute("data-state", "expanded");
});

test("jumping to a channel with ⌘K focuses its composer", async ({ page }) => {
  await openChat(page);
  await sidebarLink(page, "design").click();
  await expect(composer(page, "Message #design")).toBeFocused();
  const menu = page.getByRole("dialog", { name: "Command menu" });
  await expect(async () => {
    await page.keyboard.press("ControlOrMeta+k");
    await expect(menu).toBeVisible({ timeout: 1000 });
  }).toPass();
  await menu.getByRole("combobox").fill("general");
  await expect(
    menu.getByRole("option", { name: GENERAL_OPTION }).first()
  ).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(menu).toHaveCount(0);
  await expect(composer(page, "Message #general")).toBeFocused();
});

test("a sent message can be edited and deleted", async ({ page }) => {
  await openChat(page);
  await sidebarLink(page, "general").click();
  const text = `Web e2e hello ${STAMP}`;
  const box = composer(page, "Message #general");
  await box.click();
  await box.pressSequentially(text);
  await box.press("Enter");
  const sent = message(page, text);
  await expect(sent).toBeVisible();

  await sent.hover();
  await sent.getByRole("button", { name: "More actions" }).click();
  await page.getByRole("menuitem", { name: "Edit message" }).click();
  const editor = composer(page, "Edit message");
  await expect(editor).toBeFocused();
  await editor.press("ControlOrMeta+a");
  await editor.pressSequentially(`Web e2e edited ${STAMP}`);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  const edited = message(page, `Web e2e edited ${STAMP}`);
  await expect(edited).toContainText("(edited)");
  await expect(message(page, text)).toBeHidden();

  await edited.hover();
  await edited.getByRole("button", { name: "More actions" }).click();
  await page.getByRole("menuitem", { name: "Delete message" }).click();
  const confirm = page.getByRole("dialog", { name: "Delete message?" });
  await expect(confirm).toContainText("Delete message?");
  await confirm.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(message(page, `Web e2e edited ${STAMP}`)).toHaveCount(0);
  await page.reload();
  await expect(
    message(page, "Offsite dates are locked: 12 to 14 March in Lisbon.")
  ).toBeVisible();
  await expect(message(page, `Web e2e edited ${STAMP}`)).toHaveCount(0);
});

test("a reaction can be added and removed", async ({ page }) => {
  await openChat(page);
  await sidebarLink(page, "design").click();
  const notes = message(page, "Call notes attached");
  await notes.getByRole("button", { name: "Add reaction" }).click();
  await page.getByRole("textbox", { name: "Search emoji" }).fill("tada");
  await page.getByRole("button", { name: ":tada:" }).first().click();
  const tada = notes.getByRole("button", { name: "🎉 1" });
  await expect(tada).toHaveAttribute("aria-pressed", "true");
  await tada.click();
  await expect(tada).toBeHidden();
  const hands = notes.getByRole("button", { name: "🙌 1" });
  await hands.click();
  await expect(notes.getByRole("button", { name: "🙌 2" })).toBeVisible();
  await notes.getByRole("button", { name: "🙌 2" }).click();
  await expect(hands).toBeVisible();
});

test("arrow keys move around the emoji picker and Enter picks", async ({
  page,
}) => {
  await openChat(page);
  await sidebarLink(page, "design").click();
  const notes = message(page, "Call notes attached");
  await notes.getByRole("button", { name: "Add reaction" }).click();
  const search = page.getByRole("textbox", { name: "Search emoji" });
  const selected = page
    .getByRole("group", { name: "Emoji results" })
    .locator('[data-selected="true"]');
  await expect(search).toBeFocused();
  await search.fill("face");
  await expect(selected).toHaveAttribute("data-index", "0");
  for (const [key, index] of [
    ["ArrowRight", "1"],
    ["ArrowDown", "10"],
    ["ArrowLeft", "9"],
    ["ArrowUp", "0"],
    ["ArrowRight", "1"],
  ] as const) {
    await search.press(key);
    await expect(selected).toHaveAttribute("data-index", index);
  }
  await expect(search).toBeFocused();
  await search.press("Enter");
  await expect(search).toBeHidden();
  await expect(
    notes.getByRole("button", { pressed: true }).first()
  ).toBeVisible();
});

test("the emoji picker heading hides emoji scrolling under it", async ({
  page,
}) => {
  await openChat(page);
  await sidebarLink(page, "design").click();
  const notes = message(page, "Call notes attached");
  await notes.getByRole("button", { name: "Add reaction" }).click();
  const results = page.getByRole("group", { name: "Emoji results" });
  await expect(results.getByRole("button").first()).toBeVisible();
  await results.evaluate((element) => {
    element.scrollTop = 1013;
  });
  await expect
    .poll(() =>
      results.evaluate((element) => {
        const box = element.getBoundingClientRect();
        const overlay = element.parentElement?.querySelector<HTMLElement>(
          ":scope > [aria-hidden]"
        );
        if (!overlay) {
          return { covered: false, frosted: false };
        }
        overlay.style.pointerEvents = "auto";
        const covered = [1, 14, 27].every((dy) =>
          [8, box.width / 2, box.width - 24].every((dx) =>
            overlay.contains(
              document.elementFromPoint(box.left + dx, box.top + dy)
            )
          )
        );
        overlay.style.pointerEvents = "";
        const style = getComputedStyle(overlay);
        return {
          covered,
          frosted:
            style.backdropFilter.includes("blur") &&
            style.backgroundColor !== "rgba(0, 0, 0, 0)",
        };
      })
    )
    .toEqual({ covered: true, frosted: true });
});

test("Notifications lists mentions, DMs, threads and channels in one list", async ({
  browser,
  page,
}) => {
  await prepareChat(browser);
  await openNotifications(page);
  const sidebar = chatSidebar(page);
  const list = sidebar.getByRole("navigation", {
    name: "Notifications",
    exact: true,
  });
  const group = (name: string) => list.getByRole("list", { name });
  await expect(group("Threads")).toContainText("Deploy approval: billing-api");
  await expect(
    group("Channels").getByRole("link", { name: "customers" })
  ).toBeVisible();
  await sidebar.getByRole("button", { name: SHOW_UNREAD }).click();
  await page.getByRole("menuitem", { name: "All conversations" }).click();
  await expect(page).toHaveURL(ALL_URL);
  await expect(list.getByRole("link", { name: "customers" })).toBeVisible();
  await expect(
    list.getByRole("link", { exact: true, name: "design" })
  ).toBeVisible();
});

test("search finds a seeded message and opens it", async ({ page }) => {
  await openChat(page);
  await chatSidebar(page).getByRole("button", { name: "Search" }).click();
  const input = page.getByRole("textbox", { name: "Search" });
  await input.fill("Harbor renewed");
  await input.press("Enter");
  const result = page.getByRole("link", {
    name: "Open message from Sarah Kim",
  });
  await expect(result).toHaveCount(1);
  await expect(page.getByRole("main")).toContainText(
    "Harbor renewed for two more years."
  );
  await result.click();
  await expect(page).toHaveURL(CONVERSATION_URL);
  await expect(
    message(page, "Harbor renewed for two more years.")
  ).toBeVisible();
  await expect(
    page.getByRole("textbox", { name: "Message #customers" })
  ).toBeVisible();
});

test("channel details open from the header and close", async ({ page }) => {
  await openChat(page);
  await sidebarLink(page, "design").click();
  await page
    .getByRole("main")
    .getByRole("button", { name: "More" })
    .first()
    .click();
  await page.getByRole("menuitem", { name: "Channel details" }).click();
  const details = page.getByRole("dialog", { name: "design" });
  await expect(details).toContainText(
    "Product, design reviews and the Northwind pilot"
  );
  await details.getByRole("link", { name: "Members" }).click();
  await expect(details).toContainText("Maya Chen");
  await details.getByRole("link", { name: "Settings" }).click();
  await expect(details).toContainText("Posting permissions");
  await details.getByRole("button", { name: "Close" }).click();
  await expect(details).toBeHidden();
  await expect(message(page, "Northwind signed page is live")).toBeVisible();
});

test("Drafts & sent lists drafts, scheduled and sent messages", async ({
  page,
}) => {
  await openChat(page);
  await sidebarLink(page, "eng").click();
  const draft = `Unsent draft ${STAMP}`;
  const box = composer(page, "Message #eng");
  await box.click();
  await box.pressSequentially(draft);
  await sidebarLink(page, "general").click();
  const scheduled = `Scheduled note ${STAMP}`;
  const general = composer(page, "Message #general");
  await general.click();
  await general.pressSequentially(scheduled);
  await page.getByRole("button", { name: "Schedule message" }).click();
  await page.getByRole("menuitem").first().click();
  await expect(general).toHaveText("");

  await chatSidebar(page).getByRole("link", { name: "Drafts & sent" }).click();
  const main = page.getByRole("main");
  const tabs = main.getByRole("navigation", { name: "Drafts and sent" });
  await expect(main).toContainText(draft);
  await tabs.getByRole("link", { name: "Scheduled" }).click();
  await expect(main).toContainText(scheduled);
  await tabs.getByRole("link", { name: "Sent" }).click();
  await expect(main).toContainText("Call notes attached");
  await expect(main).toContainText("Northwind kickoff is booked for the 4th.");
  await expect(main).not.toContainText(scheduled);
});

test("forwarding refreshes a warm Sent list without realtime", async ({
  page,
}) => {
  await page.route("**/v1/chat/events", (route) =>
    route.fulfill({ status: 204 })
  );
  await openChat(page, "/w/chat?view=drafts&box=sent");
  const main = page.getByRole("main");
  await expect(main).toContainText("Call notes attached");

  await sidebarLink(page, "design").click();
  const source = message(page, "Northwind signed page is live");
  await source.hover();
  await source.getByRole("button", { name: "Forward message" }).click();
  const dialog = page.getByRole("dialog", { name: "Forward message" });
  await dialog.getByRole("combobox", { name: "Forward to" }).fill("general");
  await dialog
    .getByRole("option")
    .getByText("general", { exact: true })
    .click();
  const note = `Forwarded to general ${STAMP}`;
  await dialog.getByRole("textbox", { name: "Add a message" }).fill(note);
  await dialog.getByRole("button", { name: "Forward message" }).click();
  await expect(dialog).toBeHidden();

  await chatSidebar(page).getByRole("link", { name: "Drafts & sent" }).click();
  await main
    .getByRole("navigation", { name: "Drafts and sent" })
    .getByRole("link", { name: "Sent", exact: true })
    .click();
  await expect(main.getByText(note, { exact: false })).toBeVisible();
});

test("Later keeps saved messages across its tabs", async ({ page }) => {
  await openChat(page);
  await sidebarLink(page, "customers").click();
  const renewal = message(page, "Harbor renewed for two more years.");
  await renewal.hover();
  await renewal.getByRole("button", { name: "Save for later" }).click();

  await chatSidebar(page).getByRole("link", { name: LATER_ROW }).click();
  const main = page.getByRole("main");
  const tabs = main.getByRole("navigation", { name: "Later" });
  await expect(main).toContainText("Harbor renewed for two more years.");
  await main.getByRole("button", { name: "Mark complete" }).click();
  await expect(main).toContainText("Nothing saved for later");
  await tabs.getByRole("link", { name: "Completed" }).click();
  await expect(main).toContainText("Harbor renewed for two more years.");
  await tabs.getByRole("link", { name: "Archived" }).click();
  await expect(main).not.toContainText("Harbor renewed for two more years.");
});
