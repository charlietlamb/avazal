import { expect, test } from "@playwright/test";
import { openChat } from "../chat";

const GENERAL = /^general(?: \d+)?$/;
const CALENDAR = /\/w\/calendar/;
const sidebar = '[data-design="chat-sidebar"]';

test("a slow conversation commits immediately and cannot trap navigation", async ({
  page,
}) => {
  await openChat(page);
  const general = page.locator(sidebar).getByRole("link", { name: GENERAL });
  const href = await general.getAttribute("href");
  const id = new URL(href ?? "", page.url()).searchParams.get("conversation");
  let release: () => void = () => undefined;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(`**/v1/chat/conversations/${id}**`, async (route) => {
    await held;
    await route.continue().catch(() => undefined);
  });
  try {
    await general.click();
    await expect(
      page.getByRole("button", { name: "Close general", exact: true })
    ).toBeVisible({ timeout: 1500 });
    await page.locator(sidebar).getByText("design", { exact: true }).click();
    await expect(
      page.getByRole("textbox", { name: "Message #design", exact: true })
    ).toBeVisible({ timeout: 3000 });
    release();
    await expect(
      page.getByRole("textbox", { name: "Message #design", exact: true })
    ).toBeVisible();
  } finally {
    release();
  }
});

test("leaving a loading conversation aborts its request without an error toast", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const original = window.fetch;
    window.fetch = Object.assign(
      (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        init?.signal?.addEventListener(
          "abort",
          () => {
            sessionStorage.setItem(
              "aborted-requests",
              `${sessionStorage.getItem("aborted-requests") ?? ""}\n${url}`
            );
          },
          { once: true }
        );
        return original(input, init);
      },
      { preconnect: original.preconnect }
    );
  });
  let release: () => void = () => undefined;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/v1/chat/workspaces/*/pages", (route) =>
    route.fulfill({ json: { pages: [] } })
  );
  const started = new Set<string>();
  await page.route("**/v1/chat/conversations/*/messages", async (route) => {
    started.add(new URL(route.request().url()).pathname);
    await held;
    await route.continue().catch(() => undefined);
  });
  try {
    await openChat(page, "/w/chat?view=later");
    const general = page.locator(sidebar).getByRole("link", { name: GENERAL });
    const href = await general.getAttribute("href");
    const id = new URL(href ?? "", page.url()).searchParams.get("conversation");
    const path = `/v1/chat/conversations/${id}/messages`;
    await general.click();
    await expect.poll(() => started.has(path)).toBe(true);
    await page
      .getByRole("navigation", { name: "Apps" })
      .getByRole("link", { name: "Calendar" })
      .click();
    await expect(page).toHaveURL(CALENDAR);
    await expect
      .poll(
        () => page.evaluate(() => sessionStorage.getItem("aborted-requests")),
        { timeout: 1500 }
      )
      .toContain(path);
    await expect(
      page.locator('[data-sonner-toast]:has([role="alert"])')
    ).toHaveCount(0);
  } finally {
    release();
  }
});

test("entering chat from another app never waits for workspace metadata", async ({
  page,
}) => {
  await page.goto("/w/calendar");
  let release: () => void = () => undefined;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/v1/chat/workspaces", async (route) => {
    await held;
    await route.continue().catch(() => undefined);
  });
  try {
    const rail = page.getByRole("navigation", { name: "Apps" });
    await rail.getByRole("link", { name: "Home", exact: true }).click();
    await expect
      .poll(() => new URL(page.url()).pathname, { timeout: 1500 })
      .toBe("/w/chat");
    await rail.getByRole("link", { name: "Calendar", exact: true }).click();
    await expect(page).toHaveURL(CALENDAR);
  } finally {
    release();
  }
});
