import { RUNS_PATH } from "@avazal/schema/agents/runs/runs-api";
import { expect, type Page, test } from "@playwright/test";
import { chooseRoute, connectFakeAgent, removeAllKeys } from "../agents";

const KEY_REDIRECT = /It connects Claude/;
const SETTINGS_URL = /\/w\/settings\/coding-agents$/;
const LAUNCH_PLAN = /Launch plan/;
const LAST_USED_NOW = /fix invite links\s*now$/;

const SPEC_DOC = {
  _tag: "Document",
  id: "doc_launch",
  title: "Launch plan.md",
  url: "https://avazal.com/files/doc_launch",
  source: "avazal",
};

const SPEC_MARKDOWN = "# Launch plan\n\nShip invite links on Friday.";
const IMAGE_NAME = "mock.png";
const IMAGE_TYPE = "image/png";

const imageTransfer = (page: Page, colors: readonly string[]) =>
  page.evaluateHandle(
    async ({ colors, name, mimeType }) => {
      const transfer = new DataTransfer();
      for (const color of colors) {
        const canvas = new OffscreenCanvas(64, 40);
        const context = canvas.getContext("2d");
        if (context !== null) {
          context.fillStyle = color;
          context.fillRect(0, 0, 64, 40);
        }
        const blob = await canvas.convertToBlob({ type: mimeType });
        transfer.items.add(new File([blob], name, { type: mimeType }));
      }
      return transfer;
    },
    { colors, name: IMAGE_NAME, mimeType: IMAGE_TYPE }
  );

for (const theme of ["light", "dark"] as const) {
  test(`with no agent connected, New run points to Coding agents settings · ${theme}`, async ({
    page,
  }, info) => {
    await page.emulateMedia({ colorScheme: theme });
    await page.goto("/w/agents");
    await removeAllKeys(page);
    await page.reload();

    const newRun = page
      .getByRole("list", { name: "Agents" })
      .getByRole("button", { name: "New run" });
    await expect(newRun).toBeDisabled();
    await page.keyboard.press("n");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.screenshot({
      path: info.outputPath(`agents-empty-${theme}.png`),
    });

    await page.getByRole("link", { name: "Connect an agent" }).click();
    await expect(page).toHaveURL(SETTINGS_URL);
    await expect(
      page.getByRole("heading", { name: "Coding agents" })
    ).toBeVisible();
    await expect(page.getByText("No agents connected yet.")).toBeVisible();
    await expect(page.getByText("Identities", { exact: true })).toBeVisible();
    await page.screenshot({
      path: info.outputPath(`settings-empty-${theme}.png`),
    });

    await page.getByRole("button", { name: "Connect an agent" }).click();
    const dialog = await chooseRoute(page, "capy");
    await dialog.getByLabel("API key").fill("sk-ant-api03-e2e-placeholder");
    await expect(dialog.getByText(KEY_REDIRECT)).toBeVisible();
    await page.screenshot({
      path: info.outputPath(`connect-claude-${theme}.png`),
    });

    await dialog.getByLabel("API key").fill("fake_e2e_key_1234");
    await dialog.getByRole("button", { name: "Connect", exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.locator("[data-credential]")).toHaveCount(1);
    await page.screenshot({
      path: info.outputPath(`settings-connected-${theme}.png`),
    });

    await page.goto("/w/agents");
    await expect(newRun).toBeEnabled();
    await newRun.click();
    await expect(page.locator("#prompt")).toBeFocused();

    await page.goto("/w/settings/coding-agents");
    await page.getByRole("button", { name: "Scripted actions" }).click();
    await page.screenshot({
      path: info.outputPath(`credential-menu-${theme}.png`),
    });
    await page.getByRole("menuitem", { name: "Remove" }).click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Remove" })
      .click();
    await expect(page.locator("[data-credential]")).toHaveCount(0);
  });

  test(`same-named New run images keep their identity through removal and submission · ${theme}`, async ({
    page,
  }, info) => {
    await page.emulateMedia({ colorScheme: theme });
    await connectFakeAgent(page);
    await page
      .getByRole("list", { name: "Agents" })
      .getByRole("button", { name: "New run" })
      .click();
    const prompt = page.locator("#prompt");
    await expect(prompt).toBeFocused();
    const drop = await imageTransfer(page, ["red"]);
    const form = page.locator("form").filter({ has: prompt });
    await form.dispatchEvent("dragover", { dataTransfer: drop });
    await expect(page.getByText("Drop files to attach")).toBeVisible();
    await page.screenshot({ path: info.outputPath(`drop-over-${theme}.png`) });
    await form.dispatchEvent("drop", { dataTransfer: drop });
    const remove = form.getByRole("button", { name: `Remove ${IMAGE_NAME}` });
    await expect(remove).toHaveCount(1);

    const paste = await imageTransfer(page, ["green", "blue"]);
    await prompt.evaluate((element, clipboardData) => {
      element.dispatchEvent(
        new ClipboardEvent("paste", {
          bubbles: true,
          cancelable: true,
          clipboardData,
        })
      );
    }, paste);
    await expect(remove).toHaveCount(3);
    const thumbnailSources = () =>
      form
        .locator("[data-attachments] img")
        .evaluateAll((images) =>
          images.map((image) => image.getAttribute("src") ?? "")
        );
    const sources = await thumbnailSources();
    expect(new Set(sources).size).toBe(3);
    await remove.last().focus();
    await remove.first().click();
    await expect(remove).toHaveCount(2);
    await expect(remove.last()).toBeFocused();
    const remaining = sources.slice(1);
    expect(await thumbnailSources()).toEqual(remaining);
    await prompt.fill("fix the layout in this mock");
    await page.screenshot({
      path: info.outputPath(`new-run-image-${theme}.png`),
    });

    const started = page.waitForRequest(
      (request) =>
        request.method() === "POST" &&
        new URL(request.url()).pathname === RUNS_PATH
    );
    await prompt.press("Enter");
    expect((await started).postDataJSON().images).toEqual(
      remaining.map((source) => ({
        name: IMAGE_NAME,
        mimeType: IMAGE_TYPE,
        data: source.split(",")[1],
      }))
    );
    await expect(
      page.getByText("fix the layout in this mock with 2 image").first()
    ).toBeVisible();
    await page.screenshot({ path: info.outputPath(`run-image-${theme}.png`) });
    await removeAllKeys(page);
  });

  test(`a run started under a captain joins its crew · ${theme}`, async ({
    page,
  }, info) => {
    await page.emulateMedia({ colorScheme: theme });
    await connectFakeAgent(page);
    await expect(
      page.getByRole("heading", { name: "What should we work on?" })
    ).toBeVisible();
    const prompt = page.locator("#prompt");
    await expect(prompt).toBeFocused();
    await page.screenshot({
      path: info.outputPath(`agents-home-${theme}.png`),
    });
    await page
      .getByRole("list", { name: "Agents" })
      .getByRole("button", { name: "New run" })
      .click();
    await expect(prompt).toBeFocused();
    await prompt.fill("fix invite links");
    const chip = page.getByRole("button", { name: "Captain: none" });
    await expect(chip).toBeVisible();
    await page.screenshot({
      path: info.outputPath(`new-run-captain-${theme}.png`),
    });

    await chip.click();
    const menu = page.getByRole("listbox", { name: "Captains in acme/demo" });
    await expect(menu.getByRole("option")).toHaveText([
      "No captain",
      "🦫Ada",
      "MMarlow",
    ]);
    const search = page.getByRole("combobox", { name: "Find a captain" });
    await expect(search).toBeFocused();
    await page.screenshot({
      path: info.outputPath(`captain-menu-${theme}.png`),
    });
    await search.fill("mar");
    await expect(menu.getByRole("option")).toHaveText(["MMarlow"]);
    await page.screenshot({
      path: info.outputPath(`captain-search-${theme}.png`),
    });
    await search.fill("zzz");
    await expect(menu.getByText("No captains match")).toBeVisible();
    await search.fill("ad");
    await search.press("Enter");
    await expect(menu).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Captain: Ada" })
    ).toBeVisible();
    await expect(prompt).toBeFocused();
    await page.screenshot({
      path: info.outputPath(`captain-chosen-${theme}.png`),
    });

    const started = page.waitForRequest(
      (request) =>
        request.method() === "POST" && request.url().endsWith("/v1/agents/runs")
    );
    await prompt.press("Enter");
    expect((await started).postDataJSON()).toMatchObject({
      captainId: "cap_ada",
      targetId: "demo",
    });
    await expect(
      page.getByText("fix invite links for Ada's crew").first()
    ).toBeVisible();
    const row = page
      .getByRole("complementary", { name: "Agents navigation" })
      .locator("button[aria-current=true]");
    await expect(row).toHaveText(LAST_USED_NOW);
    await page.screenshot({ path: info.outputPath(`run-crew-${theme}.png`) });
    await removeAllKeys(page);
  });

  test(`an @ mention in New run gives the agent the object · ${theme}`, async ({
    page,
  }, info) => {
    await page.emulateMedia({ colorScheme: theme });
    await page.route("**/v1/refs/search**", (route) =>
      route.fulfill({ json: [SPEC_DOC] })
    );
    await page.route(`**/v1/documents/${SPEC_DOC.id}`, (route) =>
      route.fulfill({
        json: {
          node: {
            id: SPEC_DOC.id,
            name: SPEC_DOC.title,
            parentId: null,
            kind: "file",
            revisionId: "drev_1",
            version: 1,
            updatedAt: "2026-11-18T00:00:00.000Z",
          },
          markdown: SPEC_MARKDOWN,
          draft: null,
          source: null,
        },
      })
    );
    await connectFakeAgent(page);
    const prompt = page.locator("#prompt");
    await expect(prompt).toBeFocused();
    await prompt.pressSequentially("follow @lau");
    const menu = page.getByRole("listbox");
    const doc = menu.getByRole("option", { name: LAUNCH_PLAN });
    await expect(doc).toBeVisible();
    await page.screenshot({
      path: info.outputPath(`mention-menu-${theme}.png`),
    });
    await doc.click();
    await expect(menu).toHaveCount(0);
    await expect(prompt).toHaveValue(`follow Launch plan <${SPEC_DOC.url}> `);
    await page.screenshot({
      path: info.outputPath(`mention-picked-${theme}.png`),
    });

    const started = page.waitForRequest(
      (request) =>
        request.method() === "POST" && request.url().endsWith("/v1/agents/runs")
    );
    await prompt.press("Enter");
    const { prompt: sent } = (await started).postDataJSON() as {
      prompt: string;
    };
    expect(sent).toContain(`follow Launch plan <${SPEC_DOC.url}>`);
    expect(sent).toContain("> Document: Launch plan.md");
    expect(sent).toContain("> Ship invite links on Friday.");
    await removeAllKeys(page);
  });

  test(`identity actions live in the row menu · ${theme}`, async ({
    page,
  }, info) => {
    const name = `Menu ${theme} ${Date.now()}`;
    await page.emulateMedia({ colorScheme: theme });
    await page.goto("/w/settings/agents");
    await page.getByRole("button", { name: "New identity" }).click();
    await page.locator("#name").fill(name);
    await page.getByRole("button", { name: "Create identity" }).click();
    const row = page.getByRole("listitem").filter({ hasText: name });
    await expect(row).toBeVisible();
    await expect(row.getByRole("button", { name: "Create key" })).toHaveCount(
      0
    );

    await row.getByRole("button", { name: `${name} actions` }).click();
    await expect(page.getByRole("menuitem")).toHaveText([
      "Edit",
      "Create key",
      "Delete",
    ]);
    await page.screenshot({
      path: info.outputPath(`identity-menu-${theme}.png`),
    });
    await page.getByRole("menuitem", { name: "Delete" }).click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Delete" })
      .click();
    await expect(row).toHaveCount(0);
  });
}
