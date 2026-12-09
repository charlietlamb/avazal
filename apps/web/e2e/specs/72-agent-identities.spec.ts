import { fileURLToPath } from "node:url";
import { IDENTITIES_PATH } from "@avazal/schema/agents/identity-api";
import { UserId } from "@avazal/schema/principal";
import { expect, type Page, test } from "@playwright/test";
import { connection } from "../agents";
import {
  ALL_SCOPES,
  bot,
  encodeIdentity,
  type IdentitiesFake,
  identity,
  serveIdentities,
  sessionUser,
  shot,
} from "../identities";
import {
  layoutScore,
  recordShifts,
  settle,
  shiftReport,
  takeShifts,
} from "../layout-shift";

const IDENTITIES_URL = "/w/settings/agents";
const PNG =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
const TAKEN = /is taken in/;
const REINSTALL_PREVIEW = /Until you reinstall the Avazal bot/;
const POST_AS_ME = /Post as me/;
const POST_AS_YOU = /post as you\?/;
const VIA = /^via /;
const TEAMMATE = /That’s a teammate’s name/;
const REMOVE = "Remove upload";
const ON_ANY = /On any of your connections/;
const EVERYONE = /^Everyone in /;
const CHANNEL = "general";
const UPLOAD = fileURLToPath(
  new URL("../fixtures/new-tab-backgrounds/bright-sky.jpg", import.meta.url)
);
const DATA_URL = /^data:image\/png/;
const IDENTITIES_URL_PATTERN = /\/w\/settings\/agents$/;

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

      const fronts = dialog(page).getByRole("button", { name: "Fronts" });
      await expect(fronts).toContainText("Any key");
      await fronts.scrollIntoViewIfNeeded();
      await shot(page, info, "fronts-closed", theme);
      await fronts.click();
      await expect(page.getByRole("menuitem")).toHaveCount(7);
      await expect(page.getByText(ON_ANY)).toHaveCount(0);
      await expect(page.getByRole("menu")).toHaveCSS("opacity", "1");
      await shot(page, info, "fronts-menu", theme);
      await page.getByRole("menuitem", { name: "Claude Code" }).click();
      await expect(page.getByText("Already fronted by Claude")).toBeVisible();
      await expect(page.getByRole("menu").last()).toHaveCSS("opacity", "1");
      await shot(page, info, "fronts-submenu", theme);
      await page.getByRole("menuitem", { name: "E2E" }).click();
      await expect(fronts).toContainText("Claude CodeE2E");
      await expect(page.getByRole("menu")).toHaveCount(0);
      await shot(page, info, "fronts-connection", theme);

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

    test(`can, in and prompted by sit inline · ${theme}`, async ({
      page,
    }, info) => {
      await newIdentity(page, { bot: bot(ALL_SCOPES) });
      const rows = dialog(page).getByRole("group", { name: "Can" });
      await rows.scrollIntoViewIfNeeded();
      await expect(rows.getByRole("button", { name: "Read" })).not.toHaveCount(
        0
      );
      await expect(
        dialog(page).getByRole("button", { exact: true, name: "In" })
      ).toHaveCount(0);
      await expect(
        dialog(page).getByText("Chat write · Search read")
      ).toBeVisible();
      await expect(
        dialog(page).getByText("Conversations and messages")
      ).toHaveCount(0);
      await shot(page, info, "rows-can", theme);
      const chat = dialog(page).getByRole("group", { name: "Chat access" });
      await chat.getByRole("button", { name: "Read" }).click();
      await expect(
        dialog(page).getByText("Read only: Chat, Search")
      ).toBeVisible();
      const widths = await Promise.all(
        ["None", "Read", "Write"].map(
          async (name) =>
            (await chat.getByRole("button", { name }).boundingBox())?.width
        )
      );
      expect(new Set(widths).size).toBe(1);
      await chat.getByRole("button", { name: "Write" }).click();
      await dialog(page)
        .getByRole("button", { name: "Only you" })
        .scrollIntoViewIfNeeded();
      await shot(page, info, "rows-default", theme);

      await dialog(page)
        .getByRole("button", { name: "Chosen channels" })
        .click();
      await dialog(page).getByRole("button", { name: "Add channels" }).click();
      const find = page.getByPlaceholder("Find a channel");
      await find.fill(CHANNEL);
      await expect(page.getByRole("dialog").last()).toHaveCSS("opacity", "1");
      await shot(page, info, "rows-channel-search", theme);
      await page.keyboard.press("Enter");
      await page.keyboard.press("Escape");
      const chip = dialog(page).getByRole("button", {
        name: `Remove #${CHANNEL}`,
      });
      await expect(chip).toBeVisible();
      await dialog(page).getByRole("button", { name: EVERYONE }).click();
      await expect(find).toHaveCount(0);
      await shot(page, info, "rows-channels", theme);

      await chip.click();
      await dialog(page)
        .getByRole("button", { name: "Create identity" })
        .click();
      await expect(
        dialog(page).getByText("Pick at least one channel.")
      ).toBeVisible();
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
      const me = (await sessionUser(page)).name;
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

    test(`one picture menu regenerates, uploads and removes · ${theme}`, async ({
      page,
    }, info) => {
      await newIdentity(page, { bot: bot(ALL_SCOPES) });
      const avatar = dialog(page).getByRole("button", {
        name: "Change picture",
      });
      const image = avatar.locator("img");
      const before = (await image.getAttribute("src")) ?? "";
      await avatar.click();
      await expect(page.getByRole("menuitem", { name: REMOVE })).toHaveCount(0);
      await expect(page.getByRole("menu")).toHaveCSS("opacity", "1");
      await shot(page, info, "picture-menu", theme);
      await page.getByRole("menuitem", { name: "Regenerate" }).click();
      await expect(image).not.toHaveAttribute("src", before);

      await dialog(page)
        .getByLabel("Upload picture")
        .setInputFiles({
          buffer: Buffer.from(PNG, "base64"),
          mimeType: "image/png",
          name: "face.png",
        });
      await dialog(page)
        .getByRole("button", { exact: true, name: "Use picture" })
        .click();
      await expect(image).toHaveAttribute("src", DATA_URL);
      await avatar.click();
      await page.getByRole("menuitem", { name: REMOVE }).click();
      await expect(image).not.toHaveAttribute("src", DATA_URL);
    });

    test(`preview shows the identity or you, generated or uploaded · ${theme}`, async ({
      page,
    }, info) => {
      await newIdentity(page, { bot: bot(ALL_SCOPES) });
      await dialog(page).locator("#name").fill("Claude");
      const caption = dialog(page).getByText("Posted by the Avazal app");
      await caption.scrollIntoViewIfNeeded();
      await shot(page, info, "preview-bot-generated", theme);

      await dialog(page).getByLabel("Upload picture").setInputFiles(UPLOAD);
      await dialog(page)
        .getByRole("button", { exact: true, name: "Use picture" })
        .click();
      await dialog(page).locator("#name").scrollIntoViewIfNeeded();
      await shot(page, info, "picture-uploaded", theme);
      await caption.scrollIntoViewIfNeeded();
      await shot(page, info, "preview-bot-uploaded", theme);

      await dialog(page).getByRole("radio", { name: POST_AS_ME }).click();
      await page.getByRole("button", { name: "Post as me" }).click();
      await expect(page.getByText(POST_AS_YOU)).toHaveCount(0);
      await dialog(page).getByText(VIA).scrollIntoViewIfNeeded();
      await shot(page, info, "preview-as-me-uploaded", theme);
    });

    test(`removing a saved upload sends a fresh picture · ${theme}`, async ({
      page,
    }) => {
      const saved = identity("claude", { uploaded: true });
      await open(page, { bot: bot(ALL_SCOPES), identities: [saved] });
      const patches: { picture?: string }[] = [];
      await page.route(`**${IDENTITIES_PATH}/*`, (route) => {
        patches.push(route.request().postDataJSON());
        return route.fulfill({ json: encodeIdentity(saved) });
      });
      await page.getByRole("button", { name: "Edit Claude" }).click();
      await dialog(page)
        .getByRole("button", { name: "Change picture" })
        .click();
      await page.getByRole("menuitem", { name: REMOVE }).click();
      await dialog(page).getByRole("button", { name: "Save" }).click();
      await expect.poll(() => patches.length).toBe(1);
      expect(patches[0]?.picture).not.toBe(saved.picture);
    });

    test(`the new owner of an org identity hears it moved · ${theme}`, async ({
      page,
    }, info) => {
      const fake = await open(page, { bot: bot(ALL_SCOPES) });
      const me = await sessionUser(page);
      fake.identities = [
        identity("triage", {
          audience: "org",
          name: "Triage",
          ownerUserId: UserId.make(me.id),
          scope: "org",
          transfer: { at: new Date(), byNewOwner: true, fromName: "Sam" },
        }),
      ];
      await page.goto("/w/agents");
      await expect(page.getByText("Triage now belongs to you")).toBeVisible();
      await expect(
        page.getByText("You removed Sam, so their org identity moved to you.", {
          exact: false,
        })
      ).toBeVisible();
      await shot(page, info, "transfer-notice", theme);
      await page.getByRole("button", { name: "Open" }).click();
      await expect(page).toHaveURL(IDENTITIES_URL_PATTERN);
      await expect(page.locator("[data-identity]")).toContainText("Triage");
    });
  });
}
