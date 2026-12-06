import { expect, type Page, test } from "@playwright/test";
import { signInWithTestOrg, stackQuery } from "../support";

const SESSION_CACHE = /session_data$/;
const LOADED = 60_000;

test.use({ storageState: { cookies: [], origins: [] } });
test.setTimeout(180_000);

const sessionToken = async (page: Page) => {
  const cookies = await page.context().cookies();
  const cookie = cookies.find(({ name }) => name.endsWith("session_token"));
  return decodeURIComponent(cookie?.value ?? "").split(".")[0];
};

const ageSession = async (page: Page, interval: string) => {
  await stackQuery(
    "UPDATE session SET created_at = now() - $2::interval WHERE token = $1",
    [await sessionToken(page), interval]
  );
  await page.context().clearCookies({ name: SESSION_CACHE });
};

test("an owner signed in days ago opens Settings → Profile and sees their details and sessions", async ({
  page,
}) => {
  const refused: string[] = [];
  page.on("response", (response) => {
    if (response.status() >= 400) {
      refused.push(`${response.status()} ${new URL(response.url()).pathname}`);
    }
  });
  await signInWithTestOrg(page);
  await ageSession(page, "3 days");
  await page.goto("/settings/general");
  await page
    .getByRole("navigation")
    .getByRole("link", { name: "Profile", exact: true })
    .click({ timeout: LOADED });
  await expect(page).toHaveURL((url) => url.pathname === "/settings/profile");
  await expect(page.getByLabel("Name", { exact: true })).not.toHaveValue("", {
    timeout: LOADED,
  });
  await expect(page.getByText("This device")).toBeVisible();
  await expect(page.getByText("You don't have access to this")).toHaveCount(0);
  expect(refused).toEqual([]);
});
