import { expect, type Page, test } from "@playwright/test";
import {
  addTeammate,
  grantsOf as grantsFor,
  ownerSession,
  themedShots,
} from "../share";
import { stackQuery } from "../support";

const STAMP = Date.now();
const TEAMMATE = "Priya Sharetest";
const CONTACT = `cnt_e2eshare${STAMP}`;
const SHOTS = process.env.SHARE_DIALOG_SHOTS;

test.describe.configure({ mode: "serial" });

const grantsOf = (page: Page) => grantsFor(page, "Contact", CONTACT);

const shot = (page: Page, name: string) => themedShots(page, SHOTS, name);

test("A2.3: an owner shares a contact with a teammate, changes the level and removes it through the real access API", async ({
  browser,
  page,
}) => {
  await page.goto("/w");
  const { session, user } = await ownerSession(page);
  await stackQuery(
    "INSERT INTO contacts (id, organization_id, user_id, created_at, updated_at) VALUES ($1, $2, $3, now(), now())",
    [CONTACT, session.activeOrganizationId, user.id]
  );
  const teammate = await addTeammate(browser, session.activeOrganizationId, {
    email: `priya.${STAMP}@avazal.test`,
    name: TEAMMATE,
  });

  await page.goto(`/dev/share?kind=Contact&id=${CONTACT}`);
  const dialog = page.getByRole("dialog", { name: "Share contact" });
  await expect(dialog).toBeVisible();
  const access = dialog.getByRole("region", { name: "Who has access" });
  await expect(access.getByText("(you)")).toBeVisible();
  await expect(access.getByText(TEAMMATE)).toHaveCount(0);

  await dialog
    .getByRole("combobox", { name: "Add people, channels or your workspace" })
    .fill("Priya Share");
  await dialog.getByRole("option", { name: TEAMMATE }).click();
  await dialog.getByRole("button", { name: `Share with ${TEAMMATE}` }).click();
  await expect(dialog).toBeHidden();
  await expect(
    page.getByRole("main").getByText(`Shared with ${TEAMMATE}`)
  ).toBeVisible();
  await page.getByRole("main").getByRole("button", { name: "Share" }).click();

  const row = access.getByRole("button", { name: `Access for ${TEAMMATE}` });
  await expect(row).toBeVisible();
  await expect(row).toContainText("Can view");
  const shared = await grantsOf(page);
  expect(shared.access).toEqual({ level: "manage", canShare: true });
  expect(shared.grants).toEqual([
    expect.objectContaining({
      level: "view",
      to: expect.objectContaining({ _tag: "Person", userId: teammate }),
    }),
  ]);
  await shot(page, "share-live-shared");

  await row.click();
  await page.getByRole("menuitem", { name: "Can manage" }).click();
  await expect(row).toContainText("Can manage");
  const relevelled = await grantsOf(page);
  expect(relevelled.grants).toHaveLength(1);
  expect(relevelled.grants[0]?.level).toBe("manage");

  await row.click();
  await page.getByRole("menuitem", { name: "Remove access" }).click();
  await expect(row).toHaveCount(0);
  expect((await grantsOf(page)).grants).toEqual([]);
});
