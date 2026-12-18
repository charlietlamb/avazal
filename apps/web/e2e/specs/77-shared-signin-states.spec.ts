import { expect, type Page, test } from "@playwright/test";
import { CHAT_STATE } from "../chat";
import { settle } from "../layout-shift";
import { disconnectSlack, SLACK_CONTROL } from "../slack";
import { sessionToken, stackQuery } from "../support";
import {
  ITEMS,
  LIST_TITLE,
  NOINDEX,
  outsider,
  resolved,
  SECRET_ITEM,
  SECRET_TITLE,
  SHOTS,
  type SharedSeed,
  seedShared,
  shot,
  signedOutPage,
  THEMES,
  teammate,
  themed,
} from "./75-shared-seed";

const FROM_TEAM = /shared a todo list from #sp77-team at /;
const FROM_PRIVATE = /shared a todo list from a private channel at /;
const ASK_SHARER = /lives in a private channel at .+\. Ask .+ to add you\./;
const MESSAGE_SHARER = /^Message /;
const SLACK_DM = /^https:\/\/slack\.com\/app_redirect\?/;
const SHARED_WITH_YOU = /shared this list with you\./;

let seed: SharedSeed;

const listLink = (fileId: string) => `/o/lst_${fileId}`;
const PULL_LINE = '[data-design="shared-pull-line"]';

const leaksIn = (text: string, ...titles: readonly string[]) =>
  titles.filter((title) => text.includes(title));

const expectNoContent = async (page: Page, id: string, titles: string[]) => {
  expect(leaksIn(await page.content(), ...titles)).toEqual([]);
  expect(leaksIn((await resolved(page, id)).body, ...titles)).toEqual([]);
};

test.use({ viewport: { width: 1440, height: 900 } });
test.describe.configure({ mode: "serial" });

test.beforeAll(async ({ browser }) => {
  test.skip(
    SLACK_CONTROL === undefined,
    "needs the Slack fake: run with E2E_SLACK_PORT set"
  );
  test.setTimeout(240_000);
  seed = await seedShared(browser, "sp77");
});

test.afterAll(async ({ browser }) => {
  if (SLACK_CONTROL !== undefined) {
    await disconnectSlack(browser);
  }
});

test("SP-01 SP-19: a signed-out visitor gets the sign-in card with who and where, never the list", async ({
  browser,
}) => {
  const page = await signedOutPage(browser);
  const response = await page.goto(listLink(seed.list.id));
  expect(response?.headers()["x-robots-tag"]).toBe(NOINDEX);
  await expect(
    page.getByRole("heading", { name: "Sign in to open this list" })
  ).toBeVisible();
  await expect(page.getByText(FROM_TEAM)).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Continue with Google" })
  ).toBeVisible();
  await expect(
    page.getByText("Use the Google account your team works in.")
  ).toBeVisible();
  await expectNoContent(page, `lst_${seed.list.id}`, [LIST_TITLE, ...ITEMS]);

  await page.goto(listLink(seed.secret.id));
  await expect(page.getByText(FROM_PRIVATE)).toBeVisible();
  const privateId = `lst_${seed.secret.id}`;
  await expectNoContent(page, privateId, [SECRET_TITLE, SECRET_ITEM]);
  expect(
    (
      await page.request.post("/v1/access/requests", {
        data: { sourceObjectId: privateId },
      })
    ).status()
  ).toBe(401);
  const pullLine = page.locator(PULL_LINE);
  await expect(pullLine).toContainText("Made with Avazal");
  await expect(
    pullLine.getByRole("link", { name: "Get started" })
  ).toHaveAttribute("href", "/");
  await page.context().close();
});

test("SP-04: a teammate outside the private channel is told who to ask and can message them", async ({
  browser,
}) => {
  const { email, page } = await teammate(browser, "sp04");
  await page.goto(listLink(seed.secret.id));
  await expect(
    page.getByRole("heading", { name: "You're not in this channel" })
  ).toBeVisible();
  await expect(page.getByText(ASK_SHARER)).toBeVisible();
  const message = page.getByRole("link", { name: MESSAGE_SHARER });
  await expect(message).toHaveAttribute("href", SLACK_DM);
  await expect(
    page.getByRole("button", { name: "Switch account" })
  ).toBeVisible();
  await expect(page.getByText(`Signed in as ${email}`)).toBeVisible();
  await expect(page.locator(PULL_LINE)).toHaveCount(0);
  await expectNoContent(page, `lst_${seed.secret.id}`, [
    SECRET_TITLE,
    SECRET_ITEM,
  ]);
  await page.context().close();
});

test("SP-05: an outsider can ask for access to this list without seeing any private content", async ({
  browser,
}) => {
  const { page } = await outsider(browser, "sp05");
  const id = `lst_${seed.list.id}`;
  await page.goto(`/o/${id}`);
  await expect(
    page.getByRole("heading", { name: "Request access" })
  ).toBeVisible();
  await expect(page.getByText(SHARED_WITH_YOU)).toBeVisible();
  await expectNoContent(page, id, [LIST_TITLE, ...ITEMS]);
  await page.getByRole("button", { name: "Request access" }).click();
  await expect(
    page.getByRole("heading", { name: "Request sent" })
  ).toBeVisible();
  await expectNoContent(page, id, [LIST_TITLE, ...ITEMS]);
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Request sent" })
  ).toBeVisible();
  await expectNoContent(page, id, [LIST_TITLE, ...ITEMS]);
  const rows = await stackQuery<{ source_object_id: string }>(
    "SELECT r.source_object_id FROM resource_access_requests r JOIN session s ON s.user_id = r.user_id WHERE s.token = $1",
    [await sessionToken(page)]
  );
  expect(rows).toEqual([{ source_object_id: id }]);
  await page.goto(listLink(seed.secret.id));
  await expect(
    page.getByRole("button", { name: "Request access" })
  ).toBeVisible();
  await expectNoContent(page, `lst_${seed.secret.id}`, [
    SECRET_TITLE,
    SECRET_ITEM,
  ]);
  await page.context().close();
});

for (const theme of THEMES) {
  test(`screenshot: cards, ${theme}`, async ({ browser }) => {
    test.skip(SHOTS === undefined, "set SHARED_PAGES_SHOTS=<dir> to capture");
    const signedOut = await signedOutPage(browser);
    await themed(signedOut, theme);
    await signedOut.goto(listLink(seed.list.id));
    await expect(
      signedOut.getByRole("button", { name: "Continue with Google" })
    ).toBeVisible();
    await settle(signedOut);
    await shot(signedOut, `shared-sign-in-${theme}`);
    await signedOut.goto("/o/lst_F0NOSUCHLIST");
    await expect(
      signedOut.getByRole("heading", { name: "This link no longer works" })
    ).toBeVisible();
    await settle(signedOut);
    await shot(signedOut, `shared-gone-${theme}`);
    await signedOut.context().close();

    const mate = await teammate(browser, `shot-mate-${theme}`);
    await themed(mate.page, theme);
    await mate.page.goto(listLink(seed.secret.id));
    await expect(
      mate.page.getByRole("link", { name: MESSAGE_SHARER })
    ).toBeVisible();
    await settle(mate.page);
    await shot(mate.page, `shared-denied-${theme}`);
    await mate.page.context().close();

    const other = await outsider(browser, `shot-other-${theme}`);
    await themed(other.page, theme);
    await other.page.goto(listLink(seed.list.id));
    await expect(
      other.page.getByRole("heading", { name: "Request access" })
    ).toBeVisible();
    await settle(other.page);
    await shot(other.page, `shared-request-${theme}`);
    await other.page.context().close();
  });
}

test.describe("as a member", () => {
  test.use({ storageState: CHAT_STATE });

  test("SP-14: run and Linear issue links open their own views, never chat", async ({
    page,
  }) => {
    await page.goto("/o/arun_01JRUN");
    await page.waitForURL("**/agents**");
    await page.goto("/o/lin_ENG-412");
    await page.waitForURL((url) => !url.pathname.startsWith("/o/"));
    expect(new URL(page.url()).pathname).not.toBe("/w/chat");
  });

  test("SP-08: a deleted list and an unknown id both say the link no longer works", async ({
    page,
  }) => {
    await page.goto("/o/lst_F0NOSUCHLIST");
    await expect(
      page.getByRole("heading", { name: "This link no longer works" })
    ).toBeVisible();
    await stackQuery(
      "UPDATE chat_files SET deleted_at = now() WHERE external_id = $1",
      [seed.secret.id]
    );
    await page.goto(listLink(seed.secret.id));
    await expect(
      page.getByRole("heading", { name: "This link no longer works" })
    ).toBeVisible();
    await expectNoContent(page, `lst_${seed.secret.id}`, [SECRET_TITLE]);
  });
});
