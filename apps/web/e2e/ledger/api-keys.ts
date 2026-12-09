import type { Locator, Page } from "@playwright/test";
import { sessionToken, signInWithTestOrg, stackQuery } from "../support";

export const VISIBLE_SHADOW = /\s(?:[1-9]|0\.\d)[\d.]*px/;

export const readWith = (secret: string) =>
  fetch(`${process.env.LEDGER_API_URL}/v1/members.list`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${secret}`,
      "content-type": "application/json",
    },
    body: "{}",
  }).then((response) => response.status);

export const signInWithNoAccess = async (page: Page) => {
  await signInWithTestOrg(page);
  const [{ userId }] = await stackQuery<{ userId: string }>(
    `select user_id as "userId" from session where token = $1`,
    [await sessionToken(page)]
  );
  await stackQuery(
    "update ledger.keys set revoked_at = now() where created_by = $1 and revoked_at is null",
    [userId]
  );
  await stackQuery("delete from ledger.oauth_consent where user_id = $1", [
    userId,
  ]);
};

export const panelOf = (page: Page) =>
  page
    .getByRole("heading", { level: 1, name: "API keys", exact: true })
    .locator("..");

export const sectionTitles = (page: Page) =>
  page.locator("section > header > h2");

export const shadowOf = (locator: Locator) =>
  locator.evaluate((element) => getComputedStyle(element).boxShadow);

export const navLink = (page: Page, name: string) =>
  page.getByRole("navigation").getByRole("link", { name, exact: true });
