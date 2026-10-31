import { expect, type Page } from "@playwright/test";
import { test } from "../design-test";

async function setup(
  page: Page,
  options: {
    canWrite?: boolean;
    outcome?: string;
    lost?: boolean;
    draft?: string;
    resolveDelay?: number;
  } = {}
) {
  const document = {
    node: {
      id: "doc_auto",
      name: "Publish",
      parentId: null,
      kind: "file",
      revisionId: "drev_base",
      version: 1,
      updatedAt: "2026-10-29T00:00:00Z",
    },
    markdown: "Original",
    draft: options.draft
      ? {
          markdown: options.draft,
          revisionId: "drev_draft1",
          baseRevisionId: "drev_base",
          generation: 1,
        }
      : (null as null | {
          markdown: string;
          revisionId: string;
          baseRevisionId: string;
          generation: number;
        }),
    source: {
      provider: "slack",
      remoteId: "FAUTO",
      url: "https://example.com/canvas",
      canWrite: options.canWrite ?? true,
    },
  };
  let generation = document.draft?.generation ?? 0;
  let outcome = options.outcome ?? "verified";
  const requests: Array<{
    idempotencyKey: string;
    expectedGeneration: number;
  }> = [];
  const operations = new Map<
    string,
    {
      id: string;
      documentId: string;
      state: string;
      nextStep: number;
      revisionId: string;
      updatedAt: string;
      markdown: string;
      generation: number;
    }
  >();
  await page.route("**/v1/documents**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/draft")) {
      const input = route.request().postDataJSON();
      if (
        input.expectedGeneration !== (document.draft?.generation ?? 0) ||
        (document.draft &&
          input.baseRevisionId !== document.draft.baseRevisionId)
      ) {
        return route.fulfill({
          status: 409,
          json: { reason: "Draft changed" },
        });
      }
      generation++;
      document.draft = {
        markdown: input.markdown,
        revisionId: `drev_draft${generation}`,
        baseRevisionId: input.baseRevisionId,
        generation,
      };
    }
    if (path.endsWith("/draft/resolve")) {
      const input = route.request().postDataJSON();
      if (
        input.baseRevisionId !== document.node.revisionId ||
        input.expectedGeneration !== document.draft?.generation
      ) {
        return route.fulfill({
          status: 409,
          json: { reason: "Changed again" },
        });
      }
      generation++;
      document.draft = {
        markdown: input.markdown,
        baseRevisionId: input.baseRevisionId,
        revisionId: `drev_draft${generation}`,
        generation,
      };
    }
    if (path.endsWith("/draft/resolve") && options.resolveDelay) {
      await new Promise((done) => setTimeout(done, options.resolveDelay));
    }
    if (path.endsWith("/publish")) {
      const input = route.request().postDataJSON();
      requests.push(input);
      let op = operations.get(input.idempotencyKey);
      if (!op) {
        if (
          !document.draft ||
          input.expectedGeneration !== document.draft.generation
        ) {
          return route.fulfill({
            status: 409,
            json: { reason: "Stale draft" },
          });
        }
        op = {
          id: `dop_${operations.size + 1}`,
          documentId: "doc_auto",
          state: "queued",
          nextStep: 0,
          revisionId: document.draft.revisionId,
          updatedAt: document.node.updatedAt,
          markdown: document.draft.markdown,
          generation: document.draft.generation,
        };
        operations.set(input.idempotencyKey, op);
      }
      if (options.lost && requests.length === 1) {
        return route.fulfill({
          status: 500,
          json: { reason: "Acknowledgement lost" },
        });
      }
      return route.fulfill({ json: op });
    }
    if (path.includes("/operations/")) {
      const op = [...operations.values()].find((item) =>
        path.endsWith(item.id)
      );
      if (!op) {
        return route.fulfill({ status: 404 });
      }
      if (op.state === "queued" && outcome !== "queued") {
        op.state = outcome;
        if (outcome === "verified") {
          document.markdown = op.markdown;
          document.node.revisionId = `drev_remote${op.generation}`;
          if (document.draft?.generation === op.generation) {
            document.draft = null;
          } else if (document.draft) {
            document.draft.baseRevisionId = document.node.revisionId;
          }
        }
        if (outcome === "conflict") {
          document.markdown = "Edited in Slack";
          document.node.revisionId = "drev_conflict";
        }
      }
      return route.fulfill({ json: op });
    }
    return route.fulfill({ json: document });
  });
  await page.goto("/dev/document-sync?source=true");
  const editor = page.getByRole("textbox", { name: "Document editor" });
  await expect(editor).toBeVisible({ timeout: 20_000 });
  return {
    editor,
    document,
    requests,
    operations,
    complete: () => {
      outcome = "verified";
    },
    editRemotely: (markdown: string) => {
      document.markdown = markdown;
      document.node.revisionId = "drev_remote_edit";
    },
  };
}

const QUIET_MS = 1700;

const publishButton = (page: Page) =>
  page.getByRole("button", { name: "Publish to Slack", exact: true });

const expectDraftSaved = async (
  state: Awaited<ReturnType<typeof setup>>,
  markdown: string
) => {
  await expect.poll(() => state.document.draft?.markdown.trim()).toBe(markdown);
};

const publish = async (page: Page) => {
  await publishButton(page).click();
};

test("Opening reuses the document response and only the saved document polls", async ({
  page,
}) => {
  let connections = 0;
  let reads = 0;
  page.on("response", (response) => {
    const path = new URL(response.url()).pathname;
    if (path === "/v1/documents/slack/connect") {
      connections++;
    }
    if (path === "/v1/documents/doc_auto") {
      reads++;
    }
  });
  await setup(page);
  expect(connections).toBe(1);
  expect(reads).toBe(0);
  await expect.poll(() => reads, { timeout: 20_000 }).toBe(1);
  expect(connections).toBe(1);
});

test("Edits save a draft and nothing reaches Slack until Publish", async ({
  page,
}) => {
  const state = await setup(page);
  await state.editor.fill("Saved but not published");
  await expectDraftSaved(state, "Saved but not published");
  await expect(
    page.getByText("Not published to Slack", { exact: true })
  ).toBeVisible();
  await expect(publishButton(page)).toBeVisible();
  await page.waitForTimeout(QUIET_MS);
  expect(state.requests).toHaveLength(0);
  expect(state.document.markdown).toBe("Original");
  await page.reload();
  await expect(state.editor).toHaveText("Saved but not published");
  await page.waitForTimeout(QUIET_MS);
  expect(state.requests).toHaveLength(0);
});

test("Publish sends once, verifies remotely and shows synced", async ({
  page,
}) => {
  const state = await setup(page);
  await state.editor.fill("Published on purpose");
  await expectDraftSaved(state, "Published on purpose");
  await publish(page);
  await expect(
    page.getByText("Synced with Slack", { exact: true })
  ).toBeVisible();
  expect(state.document.markdown.trim()).toBe("Published on purpose");
  await expect(publishButton(page)).toHaveCount(0);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.waitForTimeout(QUIET_MS);
  expect(state.requests).toHaveLength(1);
});

test("Rapid edits publish only the latest saved revision", async ({ page }) => {
  const state = await setup(page);
  for (const text of ["One", "Two", "Latest café 👋"]) {
    await state.editor.fill(text);
  }
  await expectDraftSaved(state, "Latest café 👋");
  await publish(page);
  await expect
    .poll(() => state.document.markdown.trim())
    .toBe("Latest café 👋");
  expect(state.requests).toHaveLength(1);
});

test("Typing during a publish waits for the next explicit Publish", async ({
  page,
}) => {
  const state = await setup(page, { outcome: "queued" });
  await state.editor.fill("First");
  await expectDraftSaved(state, "First");
  await publish(page);
  await expect.poll(() => state.requests.length).toBe(1);
  await state.editor.evaluate((element) =>
    element.setAttribute("data-instance", "original")
  );
  await state.editor.fill("Second while syncing");
  await expectDraftSaved(state, "Second while syncing");
  state.complete();
  await expect.poll(() => state.document.markdown.trim()).toBe("First");
  await expect(publishButton(page)).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(QUIET_MS);
  expect(state.requests).toHaveLength(1);
  await expect(state.editor).toHaveAttribute("data-instance", "original");
  await publish(page);
  await expect
    .poll(() => state.document.markdown.trim(), { timeout: 15_000 })
    .toBe("Second while syncing");
  expect(state.requests).toHaveLength(2);
});

test("A lost publish acknowledgement retries the same operation identity", async ({
  page,
}) => {
  const state = await setup(page, { lost: true });
  await state.editor.fill("Once only");
  await expectDraftSaved(state, "Once only");
  await publish(page);
  await expect
    .poll(() => state.document.markdown.trim(), { timeout: 15_000 })
    .toBe("Once only");
  expect(state.requests).toHaveLength(2);
  expect(state.requests[0]?.idempotencyKey).toBe(
    state.requests[1]?.idempotencyKey
  );
  expect(state.operations.size).toBe(1);
});

test("Reload with a saved draft never publishes it on its own", async ({
  page,
}) => {
  const state = await setup(page, { draft: "Resume me" });
  await expect(state.editor).toHaveText("Resume me");
  await expect(publishButton(page)).toBeVisible();
  await page.waitForTimeout(QUIET_MS);
  await page.reload();
  await expect(publishButton(page)).toBeVisible();
  await page.waitForTimeout(QUIET_MS);
  expect(state.requests).toHaveLength(0);
  expect(state.document.markdown).toBe("Original");
});

for (const [outcome, label] of [
  ["unknown", "Sync paused · waiting for Slack confirmation"],
  ["failed", "Saved · couldn't sync"],
]) {
  test(`${outcome} after Publish keeps later edits unpublished`, async ({
    page,
  }) => {
    const state = await setup(page, { outcome });
    await state.editor.fill("Preserve this");
    await expectDraftSaved(state, "Preserve this");
    await publish(page);
    await expect(page.getByText(label, { exact: true })).toBeVisible();
    await state.editor.fill("Preserve newer typing too");
    await expectDraftSaved(state, "Preserve newer typing too");
    await page.waitForTimeout(QUIET_MS);
    expect(state.requests).toHaveLength(1);
    await expect(publishButton(page)).toHaveCount(0);
    await expect(state.editor).toContainText("Preserve newer typing too");
    await expect(
      page.getByText("Synced with Slack", { exact: true })
    ).toHaveCount(0);
  });
}

test("Missing write permission saves locally without a Publish action", async ({
  page,
}) => {
  const state = await setup(page, { canWrite: false });
  await state.editor.fill("Local copy");
  await expect(
    page.getByText("Saved · reconnect to sync", { exact: true })
  ).toBeVisible();
  await expect(publishButton(page)).toHaveCount(0);
  await page.waitForTimeout(QUIET_MS);
  expect(state.requests).toHaveLength(0);
  expect(state.document.draft?.markdown.trim()).toBe("Local copy");
});

test("A save racing its own verified publish retries with the acknowledged base", async ({
  page,
}) => {
  const state = await setup(page, { draft: "Original" });
  let rejected = false;
  await page.route("**/v1/documents/*/draft", async (route) => {
    if (rejected) {
      return route.fallback();
    }
    rejected = true;
    state.document.draft = null;
    state.document.node.revisionId = "drev_acknowledged";
    await route.fulfill({ status: 409, json: { reason: "Publish completed" } });
  });
  await state.editor.fill("New typing after publish");
  await expectDraftSaved(state, "New typing after publish");
  expect(state.document.draft?.baseRevisionId).toBe("drev_acknowledged");
  await expect(state.editor).toContainText("New typing after publish");
  expect(state.requests).toHaveLength(0);
});

test("A save racing another window never overwrites its draft", async ({
  page,
}) => {
  const state = await setup(page);
  let writes = 0;
  await page.route("**/v1/documents/*/draft", async (route) => {
    writes++;
    state.document.draft = {
      markdown: "Other window",
      revisionId: "drev_other",
      baseRevisionId: "drev_base",
      generation: 7,
    };
    await route.fulfill({
      status: 409,
      json: { reason: "Another window saved" },
    });
  });
  await state.editor.fill("My unsaved typing");
  await expect(page.getByRole("button", { name: "Retry save" })).toBeVisible();
  expect(writes).toBe(1);
  expect(state.document.draft?.markdown).toBe("Other window");
  expect(state.requests).toHaveLength(0);
  await expect(publishButton(page)).toHaveCount(0);
  await expect(state.editor).toContainText("My unsaved typing");
});

test("Publishing an emptied document sends the empty document", async ({
  page,
}) => {
  const state = await setup(page);
  await state.editor.fill("");
  await expect.poll(() => state.document.draft?.markdown).toBe("");
  await publish(page);
  await expect.poll(() => state.document.markdown).toBe("");
  await expect(
    page.getByText("Synced with Slack", { exact: true })
  ).toBeVisible();
  expect(state.requests).toHaveLength(1);
});

test("Retrying a rejected publish uses the latest saved generation", async ({
  page,
}) => {
  const state = await setup(page, { outcome: "failed" });
  await state.editor.fill("Rejected revision");
  await expectDraftSaved(state, "Rejected revision");
  await publish(page);
  await expect(page.getByRole("button", { name: "Retry sync" })).toBeVisible();
  await state.editor.fill("Newer revision to retry");
  await expectDraftSaved(state, "Newer revision to retry");
  state.complete();
  await page.getByRole("button", { name: "Retry sync" }).click();
  await expect
    .poll(() => state.document.markdown.trim())
    .toBe("Newer revision to retry");
  expect(state.requests[1]?.expectedGeneration).toBe(2);
});

test("Filename stays in chrome while Markdown headings edit and save", async ({
  page,
}) => {
  const state = await setup(page);
  await expect(
    page.getByRole("heading", { name: "Publish", exact: true })
  ).toHaveCount(0);
  await page
    .getByRole("button", { name: "View Markdown source", exact: true })
    .click();
  await page
    .getByRole("textbox", { name: "Markdown document" })
    .fill("# Editable title\n\nBody");
  await page
    .getByRole("button", { name: "View rendered", exact: true })
    .click();
  await expect(state.editor.getByRole("heading", { level: 1 })).toHaveText(
    "Editable title"
  );
  await expect
    .poll(() => state.document.draft?.markdown)
    .toContain("# Editable title");
  expect(state.document.node.name).toBe("Publish");
  expect(state.requests).toHaveLength(0);
  await expect(
    page.getByRole("button", { name: "Review changes" })
  ).toHaveCount(0);
});

test("A change made in Slack shows the conflict chooser instead of publishing", async ({
  page,
}) => {
  const state = await setup(page);
  await state.editor.fill("My unpublished edit");
  await expectDraftSaved(state, "My unpublished edit");
  state.editRemotely("Edited in Slack");
  await page.reload();
  await expect(state.editor).toContainText("My unpublished edit");
  const paused = page.getByRole("button", { name: "Sync paused", exact: true });
  await expect(paused).toBeVisible();
  await expect(publishButton(page)).toHaveCount(0);
  await paused.click();
  await expect(
    page.getByText("Edited in two places", { exact: true })
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Use my version", exact: true })
    .click();
  await expect(paused).toHaveCount(0);
  expect(state.document.draft?.baseRevisionId).toBe("drev_remote_edit");
  expect(state.requests).toHaveLength(0);
  await publish(page);
  await expect
    .poll(() => state.document.markdown.trim())
    .toBe("My unpublished edit");
  expect(state.requests).toHaveLength(1);
});

for (const choice of ["Slack", "my"]) {
  test(`Conflict after Publish uses ${choice} version and waits for the next Publish`, async ({
    page,
  }) => {
    const state = await setup(page, { outcome: "conflict" });
    await state.editor.fill("My version");
    await expectDraftSaved(state, "My version");
    await publish(page);
    await page
      .getByRole("button", { name: "Sync paused", exact: true })
      .click();
    await expect(
      page.getByText("Edited in two places", { exact: true })
    ).toBeVisible();
    state.complete();
    await page
      .getByRole("button", { name: `Use ${choice} version`, exact: true })
      .click();
    const chosen = choice === "my" ? "My version" : "Edited in Slack";
    await expect(state.editor).toContainText(chosen);
    await expect(
      page.getByRole("button", { name: "Sync paused", exact: true })
    ).toHaveCount(0);
    await expectDraftSaved(state, chosen);
    await page.waitForTimeout(QUIET_MS);
    expect(state.requests).toHaveLength(1);
    await publish(page);
    await expect.poll(() => state.requests.length).toBe(2);
    await expect(
      page.getByText("Synced with Slack", { exact: true })
    ).toBeVisible();
    expect(state.document.markdown.trim()).toBe(chosen);
  });
}

test("Conflict choices reject a stale remote version without losing edits", async ({
  page,
}) => {
  const state = await setup(page, { outcome: "conflict" });
  await state.editor.fill("Keep my draft");
  await expectDraftSaved(state, "Keep my draft");
  await publish(page);
  await page.getByRole("button", { name: "Sync paused", exact: true }).click();
  state.document.node.revisionId = "drev_changed_again";
  await page.getByRole("button", { name: "Use my version" }).click();
  await expect(page.getByRole("alert")).toContainText("changed again");
  await expect(state.editor).toContainText("Keep my draft");
  expect(state.requests).toHaveLength(1);
});

test("Typing during conflict resolution survives the chosen version", async ({
  page,
}) => {
  const state = await setup(page, { outcome: "conflict", resolveDelay: 1200 });
  await state.editor.fill("My original version");
  await expectDraftSaved(state, "My original version");
  await publish(page);
  await page.getByRole("button", { name: "Sync paused", exact: true }).click();
  state.complete();
  const resolving = page.waitForRequest("**/draft/resolve");
  await page.getByRole("button", { name: "Use Slack version" }).click();
  await resolving;
  await state.editor.fill("New typing during resolution");
  await expectDraftSaved(state, "New typing during resolution");
  await expect(state.editor).toHaveText("New typing during resolution");
  expect(state.requests).toHaveLength(1);
});

for (const theme of ["light", "dark"]) {
  for (const width of [375, 1440]) {
    test(`Quiet canvas header fits ${theme} at ${width}px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      const state = await setup(page);
      await page.evaluate((value) => {
        document.documentElement.classList.toggle("dark", value === "dark");
      }, theme);
      await page
        .getByRole("button", { name: "View Markdown source", exact: true })
        .click();
      await page
        .getByRole("textbox", { name: "Markdown document" })
        .fill(
          "# Northwind pilot brief\n\nSix-week pilot with the Northwind ops team.\n\n## Goals\n\n- Cut billing disputes by half\n- Close month-end in under three days"
        );
      await page
        .getByRole("button", { name: "View rendered", exact: true })
        .click();
      await expect
        .poll(() => state.document.draft?.markdown)
        .toContain("# Northwind pilot brief");
      const toolbar = page.locator(".canvas-document > header");
      await expect(publishButton(page)).toBeVisible();
      expect(
        await toolbar.evaluate((el) => el.scrollWidth <= el.clientWidth)
      ).toBe(true);
      await publish(page);
      await expect(
        page.getByText("Synced with Slack", { exact: true })
      ).toBeVisible();
      expect(
        await toolbar.evaluate((el) => el.scrollWidth <= el.clientWidth)
      ).toBe(true);
      await page.locator(".canvas-document").screenshot({
        path: `../../.audit/files-sync/screenshots/quiet-header-${theme}-${width}.png`,
      });
    });
  }
}
