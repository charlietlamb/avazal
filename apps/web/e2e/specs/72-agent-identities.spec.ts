import { expect, type Page, test } from "@playwright/test";
import { connection } from "../agents";
import {
  ALL_SCOPES,
  bot,
  type IdentitiesFake,
  identity,
  serveIdentities,
  shot,
} from "../identities";
import {
  layoutScore,
  recordShifts,
  settle,
  shiftReport,
  takeShifts,
} from "../layout-shift";

const IDENTITIES_URL = "/settings/agents";
const PNG =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
const TAKEN = /is taken in/;
const REINSTALL_PREVIEW = /Reinstall the Avazal bot so Slack shows/;
const POST_AS_ME = /Post as me/;
const POST_AS_YOU = /post as you\?/;
const VIA = /^via /;
const TEAMMATE = /That’s a teammate’s name/;

const dialog = (page: Page) => page.getByRole("dialog");

const open = async (page: Page, fake: Partial<IdentitiesFake>) => {
  const served = await serveIdentities(page, fake);
  await page.goto(IDENTITIES_URL);
  return served;
};

const newIdentity = async (page: Page, fake: Partial<IdentitiesFake>) => {
  await open(page, fake);
  await page.getByRole("button", { name: "New identity" }).click();
  await expect(dialog(page).getByText("New identity").first()).toBeVisible();
};

for (const theme of ["light", "dark"] as const) {
  test.describe(theme, () => {
    test.beforeEach(({ page }) => page.emulateMedia({ colorScheme: theme }));

    test(`list shows every status and the reinstall banner · ${theme}`, async ({
      page,
    }, info) => {
      await recordShifts(page);
      await open(page, {
        bot: bot(["chat:write"]),
        identities: [
          identity("claude", {
            fronts: { _tag: "Harness", harness: "claude" },
            posting: { _tag: "AsOwner" },
          }),
          identity("grok", { posting: { _tag: "AsOwner" } }),
          identity("release", { scope: "org", audience: "org" }),
          identity("paused", { enabled: false }),
        ],
      });
      const rows = page.locator("[data-identity]");
      await expect(rows).toHaveCount(4);
      await settle(page);
      const shifts = await takeShifts(page);
      expect(layoutScore(shifts), shiftReport(shifts)).toBe(0);
      await expect(rows.nth(0)).toContainText("Active");
      await expect(rows.nth(0)).toContainText(
        "@claude · Claude Code · Post as me"
      );
      await expect(rows.nth(1)).toContainText("No keys");
      await expect(rows.nth(2)).toContainText("Needs reinstall");
      await expect(rows.nth(2)).toContainText("Org");
      await expect(rows.nth(3)).toContainText("Paused");
      await expect(
        page.getByText("Reinstall to hear mentions and DMs")
      ).toBeVisible();
      await shot(page, info, "list-statuses", theme);
    });

    test(`empty list offers the bot install · ${theme}`, async ({
      page,
    }, info) => {
      await open(page, { bot: bot(null) });
      await expect(page.getByText("No identities yet")).toBeVisible();
      await expect(page.getByText("Install the Avazal bot")).toBeVisible();
      await shot(page, info, "empty-install", theme);
    });

    test(`dialog fronts, org and post as me · ${theme}`, async ({
      page,
    }, info) => {
      await newIdentity(page, {
        bot: bot(ALL_SCOPES),
        connections: [connection("claude", { _tag: "Key", hint: "1234" })],
        identities: [
          identity("claude", {
            fronts: { _tag: "Harness", harness: "claude" },
          }),
        ],
      });
      await shot(page, info, "dialog-create", theme);
      await expect(
        dialog(page).getByText("People reach it with")
      ).toBeVisible();
      await shot(page, info, "preview-persona", theme);

      await dialog(page).getByRole("button", { name: "Fronts" }).click();
      await expect(page.getByText("Already fronted by Claude")).toBeVisible();
      await shot(page, info, "fronts-menu", theme);
      await page.keyboard.press("Escape");

      await dialog(page).getByRole("button", { name: "Org" }).click();
      await expect(
        dialog(page).getByRole("radio", { name: POST_AS_ME })
      ).toBeDisabled();
      await expect(
        dialog(page).getByText("Org identities never post as a person")
      ).toBeVisible();
      await shot(page, info, "org-greys-post-as-me", theme);
      await dialog(page).getByRole("button", { name: "Personal" }).click();

      await dialog(page).getByRole("radio", { name: POST_AS_ME }).click();
      await expect(page.getByText(POST_AS_YOU)).toBeVisible();
      await shot(page, info, "post-as-me-confirm", theme);
      await page.getByRole("button", { name: "Post as me" }).click();
      await expect(page.getByText(POST_AS_YOU)).toHaveCount(0);
      await expect(dialog(page).getByText(VIA)).toBeVisible();
      await shot(page, info, "preview-as-me", theme);
    });

    test(`missing permission preview offers a reinstall · ${theme}`, async ({
      page,
    }, info) => {
      await newIdentity(page, { bot: bot(["chat:write"]) });
      await expect(dialog(page).getByText(REINSTALL_PREVIEW)).toBeVisible();
      await shot(page, info, "preview-missing-permission", theme);
    });

    test(`picture upload crops and rejects bad files · ${theme}`, async ({
      page,
    }, info) => {
      await newIdentity(page, { bot: bot(ALL_SCOPES) });
      const upload = dialog(page).getByLabel("Upload picture");
      await upload.setInputFiles({
        buffer: Buffer.from("not an image"),
        mimeType: "text/plain",
        name: "notes.txt",
      });
      await expect(dialog(page).getByRole("alert")).toContainText(
        "Choose a PNG, JPEG or GIF"
      );
      await shot(page, info, "picture-error", theme);
      await upload.setInputFiles({
        buffer: Buffer.from(PNG, "base64"),
        mimeType: "image/png",
        name: "face.png",
      });
      await expect(
        dialog(page).getByRole("button", { exact: true, name: "Use picture" })
      ).toBeVisible();
      await shot(page, info, "picture-crop", theme);
      await dialog(page)
        .getByRole("button", { exact: true, name: "Use picture" })
        .click();
      await expect(
        dialog(page).getByRole("button", { exact: true, name: "Use picture" })
      ).toHaveCount(0);
    });

    test(`name and handle errors sit under their fields · ${theme}`, async ({
      page,
    }, info) => {
      const fake = await serveIdentities(page, {
        bot: bot(ALL_SCOPES),
        identities: [identity("claude")],
      });
      await page.goto(IDENTITIES_URL);
      await page.getByRole("button", { name: "New identity" }).click();
      const me = await page.evaluate(async () => {
        const response = await fetch("/api/auth/get-session", {
          credentials: "include",
        });
        return ((await response.json()) as { user: { name: string } }).user
          .name;
      });
      const create = dialog(page).getByRole("button", {
        name: "Create identity",
      });

      await dialog(page).locator("#name").fill(me);
      await create.click();
      await expect(dialog(page).getByText(TEAMMATE)).toBeVisible();
      await shot(page, info, "error-teammate-name", theme);

      await dialog(page).locator("#name").fill("Claude");
      await create.click();
      await expect(dialog(page).getByText(TAKEN)).toBeVisible();
      await shot(page, info, "error-name-taken", theme);

      await dialog(page).locator("#name").fill("Zed");
      await dialog(page).locator("#handle").fill("zed");
      fake.rejectCreate = { field: "handle", message: "taken" };
      await create.click();
      await expect(dialog(page).getByText("@zed is taken")).toBeVisible();
      await expect(dialog(page).getByText("Try @zed-bot")).toBeVisible();
      await shot(page, info, "error-handle-taken", theme);
      expect(fake.created).toHaveLength(1);
    });
  });
}
