import { expect, type Page } from "@playwright/test";
import { test } from "../design-test";

const REVISION_PATH = /\/revisions\/([^/]+)$/;
const SYNC_PAUSED = /Sync paused/;
const RESTORE = /Restore/;

interface Draft {
  baseRevisionId: string;
  generation: number;
  markdown: string;
  revisionId: string;
}

interface Operation {
  documentId: string;
  generation: number;
  id: string;
  markdown: string;
  nextStep: number;
  replacedRevisionId: string | null;
  revisionId: string;
  state: string;
  updatedAt: string;
}

interface Options {
  readonly canWrite?: boolean;
  readonly draft?: { markdown: string; baseRevisionId?: string };
  readonly head?: { markdown: string; revisionId: string };
  readonly outcome?: string;
  readonly replaced?: string;
  readonly revisions?: Record<string, string>;
}

async function setup(page: Page, options: Options = {}) {
  const head = options.head ?? {
    markdown: "Original",
    revisionId: "drev_base",
  };
  const document = {
    node: {
      id: "doc_live",
      name: "Live",
      parentId: null,
      kind: "file",
      revisionId: head.revisionId,
      version: 1,
      updatedAt: "2026-11-04T00:00:00Z",
    },
    markdown: head.markdown,
    draft: (options.draft
      ? {
          markdown: options.draft.markdown,
          revisionId: "drev_draft1",
          baseRevisionId: options.draft.baseRevisionId ?? head.revisionId,
          generation: 1,
        }
      : null) as Draft | null,
    source: {
      provider: "slack",
      remoteId: "FLIVE",
      url: "https://example.com/canvas",
      canWrite: options.canWrite ?? true,
    },
  };
  const revisions: Record<string, string> = {
    [head.revisionId]: head.markdown,
    ...options.revisions,
  };
  let generation = document.draft?.generation ?? 0;
  let outcome = options.outcome ?? "verified";
  const requests: Array<{
    idempotencyKey: string;
    expectedGeneration: number;
  }> = [];
  const resolves: string[] = [];
  const restores: string[] = [];
  const operations = new Map<string, Operation>();
  const settle = (op: Operation) => {
    op.state = outcome;
    if (outcome !== "verified") {
      return;
    }
    op.replacedRevisionId = options.replaced ?? null;
    document.markdown = op.markdown;
    document.node.revisionId = `drev_remote${op.generation}`;
    revisions[document.node.revisionId] = op.markdown;
    if (document.draft?.generation === op.generation) {
      document.draft = null;
    } else if (document.draft) {
      document.draft.baseRevisionId = document.node.revisionId;
    }
  };
  const saveDraft = (markdown: string, baseRevisionId: string) => {
    generation++;
    document.draft = {
      markdown,
      revisionId: `drev_draft${generation}`,
      baseRevisionId,
      generation,
    };
  };
  await page.route("**/v1/documents**", (route) => {
    const path = new URL(route.request().url()).pathname;
    const input = route.request().postDataJSON?.() ?? {};
    if (path.endsWith("/draft")) {
      if (input.expectedGeneration !== (document.draft?.generation ?? 0)) {
        return route.fulfill({ status: 409, json: { reason: "Changed" } });
      }
      saveDraft(input.markdown, input.baseRevisionId);
    }
    if (path.endsWith("/draft/resolve")) {
      resolves.push(input.markdown);
      if (
        input.baseRevisionId !== document.node.revisionId ||
        input.expectedGeneration !== document.draft?.generation
      ) {
        return route.fulfill({ status: 409, json: { reason: "Changed" } });
      }
      saveDraft(input.markdown, input.baseRevisionId);
    }
    if (path.endsWith("/restore")) {
      restores.push(input.revisionId);
      saveDraft(revisions[input.revisionId] ?? "", document.node.revisionId);
    }
    const revision = REVISION_PATH.exec(path)?.[1];
    if (revision !== undefined) {
      return route.fulfill({
        json: {
          revision: {
            id: decodeURIComponent(revision),
            parentRevisionId: null,
            actorId: "usr_slack",
            origin: "remote",
            createdAt: "2026-11-04T00:00:00Z",
          },
          markdown: revisions[decodeURIComponent(revision)] ?? "",
        },
      });
    }
    if (path.endsWith("/publish")) {
      requests.push(input);
      const draft = document.draft;
      if (!draft || input.expectedGeneration !== draft.generation) {
        return route.fulfill({ status: 409, json: { reason: "Stale" } });
      }
      const op = operations.get(input.idempotencyKey) ?? {
        id: `dop_${operations.size + 1}`,
        documentId: document.node.id,
        state: "queued",
        nextStep: 0,
        revisionId: draft.revisionId,
        updatedAt: document.node.updatedAt,
        markdown: draft.markdown,
        generation: draft.generation,
        replacedRevisionId: null,
      };
      operations.set(input.idempotencyKey, op);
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
        settle(op);
      }
      return route.fulfill({ json: op });
    }
    return route.fulfill({ json: document });
  });
  await page.goto("/dev/document-sync?source=true");
  const editor = page.getByRole("textbox", { name: "Document editor" });
  await expect(editor).toBeVisible({ timeout: 20_000 });
  return {
    document,
    editor,
    requests,
    resolves,
    restores,
    complete: () => {
      outcome = "verified";
    },
  };
}

const status = (page: Page) => page.locator("[data-sync-state]").first();
const QUIET_MS = 2500;

test("Edits reach Slack on their own with no Publish button", async ({
  page,
}) => {
  const state = await setup(page);
  await state.editor.fill("Synced without asking");
  await expect
    .poll(() => state.document.markdown.trim(), { timeout: 15_000 })
    .toBe("Synced without asking");
  await expect(status(page)).toHaveAttribute("data-sync-state", "Synced");
  await expect(
    page.getByRole("button", { name: "Publish to Slack" })
  ).toHaveCount(0);
  await expect(page.getByText("Not published to Slack")).toHaveCount(0);
  await page.waitForTimeout(QUIET_MS);
  expect(state.requests).toHaveLength(1);
});

test("Rapid edits sync only the latest saved revision", async ({ page }) => {
  const state = await setup(page);
  for (const text of ["One", "Two", "Latest café 👋"]) {
    await state.editor.fill(text);
  }
  await expect
    .poll(() => state.document.markdown.trim(), { timeout: 15_000 })
    .toBe("Latest café 👋");
  await page.waitForTimeout(QUIET_MS);
  expect(state.requests).toHaveLength(1);
});

test("Syncing shows only once a sync lasts more than a second", async ({
  page,
}) => {
  const state = await setup(page, { outcome: "queued" });
  await state.editor.fill("Slow Slack");
  await expect.poll(() => state.requests.length, { timeout: 15_000 }).toBe(1);
  await expect(status(page)).toHaveAttribute("data-sync-state", "Syncing");
  state.complete();
  await expect(status(page)).toHaveAttribute("data-sync-state", "Synced", {
    timeout: 15_000,
  });
});

test("A draft saved earlier syncs when the canvas opens", async ({ page }) => {
  const state = await setup(page, { draft: { markdown: "Left from before" } });
  await expect
    .poll(() => state.document.markdown, { timeout: 15_000 })
    .toBe("Left from before");
  expect(state.requests).toHaveLength(1);
});

test("An older draft merges Slack's newer edits before it syncs", async ({
  page,
}) => {
  const state = await setup(page, {
    head: { markdown: "One\n\nTwo from Slack", revisionId: "drev_slack" },
    revisions: { drev_old: "One\n\nTwo" },
    draft: { markdown: "One mine\n\nTwo", baseRevisionId: "drev_old" },
  });
  await expect
    .poll(() => state.resolves, { timeout: 15_000 })
    .toEqual(["One mine\n\nTwo from Slack"]);
  await expect
    .poll(() => state.document.markdown, { timeout: 15_000 })
    .toBe("One mine\n\nTwo from Slack");
  await expect(state.editor).toContainText("Two from Slack");
  await expect(state.editor).toContainText("One mine");
});

test("An older draft that clashes with Slack pauses until a version is chosen", async ({
  page,
}) => {
  const state = await setup(page, {
    head: { markdown: "One\n\nTwo from Slack", revisionId: "drev_slack" },
    revisions: { drev_old: "One\n\nTwo" },
    draft: { markdown: "One\n\nTwo mine", baseRevisionId: "drev_old" },
  });
  const paused = page.getByRole("button", { name: SYNC_PAUSED });
  await expect(paused).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(QUIET_MS);
  expect(state.requests).toHaveLength(0);
  await paused.click();
  await page.getByRole("button", { name: "Use my version" }).click();
  await expect
    .poll(() => state.document.markdown, { timeout: 15_000 })
    .toBe("One\n\nTwo mine");
});

test("A failed sync says so and Retry sends a fresh request", async ({
  page,
}) => {
  const state = await setup(page, { outcome: "failed" });
  await state.editor.fill("Needs a retry");
  await expect(page.getByText("Couldn't sync", { exact: true })).toBeVisible({
    timeout: 15_000,
  });
  state.complete();
  await page.getByRole("button", { name: "Retry", exact: true }).click();
  await expect
    .poll(() => state.document.markdown.trim(), { timeout: 15_000 })
    .toBe("Needs a retry");
  expect(state.requests).toHaveLength(2);
  expect(state.requests[0]?.idempotencyKey).not.toBe(
    state.requests[1]?.idempotencyKey
  );
});

test("Without write access edits save and ask to reconnect", async ({
  page,
}) => {
  const state = await setup(page, { canWrite: false });
  await state.editor.fill("Saved here only");
  await expect
    .poll(() => state.document.draft?.markdown.trim())
    .toBe("Saved here only");
  await expect(page.getByText("Reconnect Slack to sync")).toBeVisible();
  await expect(page.getByRole("button", { name: "Reconnect" })).toBeVisible();
  await page.waitForTimeout(QUIET_MS);
  expect(state.requests).toHaveLength(0);
});

test("Offline says edits are saved here", async ({ page, context }) => {
  await setup(page);
  await context.setOffline(true);
  await expect(page.getByText("Offline · saved here")).toBeVisible();
  await context.setOffline(false);
  await expect(status(page)).toHaveAttribute("data-sync-state", "Synced");
});

test("A write that replaced a Slack paragraph offers Restore", async ({
  page,
}) => {
  const state = await setup(page, {
    replaced: "drev_slack_version",
    revisions: { drev_slack_version: "Slack wording" },
  });
  await state.editor.fill("Avazal wording");
  const toast = page.getByText("Your paragraph was replaced");
  await expect(toast).toBeVisible({ timeout: 15_000 });
  await page.getByRole("button", { name: RESTORE }).click();
  await expect.poll(() => state.restores).toEqual(["drev_slack_version"]);
});

test("Filename stays in chrome while Markdown headings edit and sync", async ({
  page,
}) => {
  const state = await setup(page);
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
    .poll(() => state.document.markdown, { timeout: 15_000 })
    .toContain("# Editable title");
  expect(state.document.node.name).toBe("Live");
});

for (const theme of ["light", "dark"]) {
  for (const width of [375, 1440]) {
    test(`Canvas header fits ${theme} at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      const state = await setup(page);
      await page.evaluate((value) => {
        document.documentElement.classList.toggle("dark", value === "dark");
      }, theme);
      await state.editor.fill("Northwind pilot brief");
      await expect(status(page)).toHaveAttribute("data-sync-state", "Synced", {
        timeout: 15_000,
      });
      const toolbar = page.locator(".canvas-document > header");
      expect(
        await toolbar.evaluate((el) => el.scrollWidth <= el.clientWidth)
      ).toBe(true);
    });
  }
}
