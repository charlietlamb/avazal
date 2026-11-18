import { expect, type Page, test } from "@playwright/test";

const SETTINGS_URL = /\/settings\/coding-agents$/;
const LAUNCH_PLAN = /Launch plan/;
const LAST_USED_NOW = /fix invite links\s*now$/;

const removeAllKeys = (page: Page) =>
  page.evaluate(async () => {
    const response = await fetch("/v1/agents/credentials", {
      credentials: "include",
    });
    const keys = (await response.json()) as { id: string; mine: boolean }[];
    for (const key of keys.filter(({ mine }) => mine)) {
      await fetch(`/v1/agents/credentials/${key.id}`, {
        method: "DELETE",
        credentials: "include",
      });
    }
  });

const connectFakeAgent = async (page: Page) => {
  await page.goto("/agents");
  await removeAllKeys(page);
  await page.goto("/settings/coding-agents");
  await page.getByRole("button", { name: "Connect agent" }).click();
  const connect = page.getByRole("dialog");
  await connect.getByLabel("API key").fill("fake_e2e_key_1234");
  await connect.getByRole("button", { name: "Connect" }).click();
  await expect(connect).toHaveCount(0);
  await page.goto("/agents");
};

const SPEC_DOC = {
  _tag: "Document",
  id: "doc_launch",
  title: "Launch plan.md",
  url: "https://avazal.com/files/doc_launch",
  source: "avazal",
};

const SPEC_MARKDOWN = "# Launch plan\n\nShip invite links on Friday.";

for (const theme of ["light", "dark"] as const) {
  test(`with no agent connected, New run points to Coding agents settings · ${theme}`, async ({
    page,
  }, info) => {
    await page.emulateMedia({ colorScheme: theme });
    await page.goto("/agents");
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
    await expect(page.getByText("No coding agents yet")).toBeVisible();
    await expect(page.getByText("Identities", { exact: true })).toBeVisible();
    await page.screenshot({
      path: info.outputPath(`settings-empty-${theme}.png`),
    });

    await page.getByRole("button", { name: "Connect agent" }).click();
    const dialog = page.getByRole("dialog");
    await expect(
      dialog.getByRole("heading", { name: "Connect Capy" })
    ).toBeVisible();
    await dialog.getByLabel("API key").fill("sk-ant-api03-e2e-placeholder");
    await expect(
      dialog.getByRole("heading", { name: "Connect Claude" })
    ).toBeVisible();
    await page.screenshot({
      path: info.outputPath(`connect-claude-${theme}.png`),
    });

    await dialog.getByLabel("API key").fill("fake_e2e_key_1234");
    await dialog.getByRole("button", { name: "Connect" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.locator("[data-credential]")).toHaveCount(1);
    await page.screenshot({
      path: info.outputPath(`settings-connected-${theme}.png`),
    });

    await page.goto("/agents");
    await expect(newRun).toBeEnabled();
    await newRun.click();
    await expect(page.locator("#prompt")).toBeFocused();

    await page.goto("/settings/coding-agents");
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

  test(`images dropped on New run reach the agent · ${theme}`, async ({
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
    const drop = await page.evaluateHandle(async () => {
      const canvas = new OffscreenCanvas(64, 40);
      const context = canvas.getContext("2d");
      if (context !== null) {
        context.fillStyle = "#7c5cff";
        context.fillRect(0, 0, 64, 40);
      }
      const blob = await canvas.convertToBlob({ type: "image/png" });
      const transfer = new DataTransfer();
      transfer.items.add(new File([blob], "mock.png", { type: "image/png" }));
      return transfer;
    });
    const form = page.locator("form").filter({ has: prompt });
    await form.dispatchEvent("dragover", { dataTransfer: drop });
    await expect(page.getByText("Drop files to attach")).toBeVisible();
    await page.screenshot({ path: info.outputPath(`drop-over-${theme}.png`) });
    await form.dispatchEvent("drop", { dataTransfer: drop });
    await expect(
      page.getByRole("button", { name: "Remove mock.png" })
    ).toBeAttached();
    await prompt.fill("fix the layout in this mock");
    await page.screenshot({
      path: info.outputPath(`new-run-image-${theme}.png`),
    });

    await prompt.press("Enter");
    await expect(
      page.getByText("fix the layout in this mock with 1 image").first()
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
      page.getByRole("heading", { name: "What should the agent do?" })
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
    await page.goto("/settings/agents");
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
