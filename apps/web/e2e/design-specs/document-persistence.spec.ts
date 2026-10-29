import { expect } from "@playwright/test";
import { test } from "../design-test";

const FILES_URL = /\/dev\/files$/;

for (const source of [false, true]) {
  test(`Document autosave survives reload · source=${source}`, async ({
    page,
  }) => {
    const id = source ? "doc_source" : "doc_native";
    let markdown = "# Persistence\n\nOriginal text";
    let draft: {
      markdown: string;
      revisionId: string;
      baseRevisionId: string;
      generation: number;
    } | null = null;
    let version = 1;
    let saves = 0;
    const document = () => ({
      node: {
        id,
        name: "Persistence",
        parentId: null,
        kind: "file",
        revisionId: `drev_${version}`,
        version,
        updatedAt: "2026-10-29T00:00:00.000Z",
      },
      markdown,
      draft,
      source: source
        ? {
            provider: "slack",
            remoteId: "FTEST",
            url: "https://example.com/canvas",
            canWrite: true,
          }
        : null,
    });
    await page.route("**/v1/documents**", async (route) => {
      const request = route.request();
      if (request.method() === "PUT") {
        const input = request.postDataJSON();
        saves++;
        if (source) {
          draft = {
            markdown: input.markdown,
            baseRevisionId: input.baseRevisionId,
            generation: (draft?.generation ?? 0) + 1,
            revisionId: `drev_draft${saves}`,
          };
        } else {
          markdown = input.markdown;
          version++;
        }
      }
      await route.fulfill({
        json:
          new URL(request.url()).pathname === "/v1/documents"
            ? { nodes: [document().node] }
            : document(),
      });
    });
    await page.goto(`/dev/document-sync?source=${source}`);
    if (source) {
      await page.getByRole("button", { name: "Edit", exact: true }).click();
    }
    const rich = page.getByRole("textbox", { name: "Document editor" });
    await expect(rich).toBeVisible({ timeout: 15_000 });
    expect(saves).toBe(0);
    await rich.locator("p").click({ clickCount: 3 });
    await page.keyboard.type("Saved after debounce 👩🏽‍💻");
    const editor = page.getByRole("textbox", { name: "Markdown document" });
    await expect.poll(() => saves, { timeout: 3000 }).toBe(1);
    await page.reload();
    await expect(
      page.getByText("Saved after debounce 👩🏽‍💻", { exact: true })
    ).toBeVisible();
    await page.getByRole("button", { name: "Markdown", exact: true }).click();
    await editor.fill("# Persistence\n\nSaved before navigation");
    await page.getByRole("link", { name: "Leave document fixture" }).click();
    await expect(page).toHaveURL(FILES_URL);
    expect(source ? document().draft?.markdown : markdown).toContain(
      "Saved before navigation"
    );
  });
}

for (const connected of [false, true]) {
  test(`Failed save and read error preserve buffer and unload guard · connected=${connected}`, async ({
    page,
  }) => {
    const document = {
      node: {
        id: connected ? "doc_source" : "doc_native",
        name: "Unsaved",
        parentId: null,
        kind: "file",
        revisionId: "drev_1",
        version: 1,
        updatedAt: "2026-10-29T00:00:00.000Z",
      },
      markdown: "# Unsaved",
      draft: null,
      source: connected
        ? {
            provider: "slack",
            remoteId: "FTEST",
            url: "https://example.com/canvas",
            canWrite: true,
          }
        : null,
    };
    let unavailable = false;
    await page.route("**/v1/documents**", (route) => {
      if (route.request().method() === "PUT") {
        return route.fulfill({ status: 409, json: { error: "conflict" } });
      }
      if (unavailable) {
        return route.fulfill({ status: 403, json: { error: "unavailable" } });
      }
      return route.fulfill({ json: document });
    });
    await page.goto(`/dev/document-sync?source=${connected}`);
    await page.getByRole("button", { name: "Markdown", exact: true }).click();
    const editor = page.getByRole("textbox", { name: "Markdown document" });
    await editor.fill("# Preserve my unsaved changes");
    await expect(
      page.getByText(connected ? "Couldn't save draft" : "Couldn't save", {
        exact: true,
      })
    ).toBeVisible();
    document.node.revisionId = "drev_external";
    document.markdown = "# New remote content";
    await page.evaluate(() =>
      window.dispatchEvent(new Event("visibilitychange"))
    );
    await expect(
      page.getByText(
        connected
          ? "Your edits are preserved. The source may have changed; review before publishing."
          : "A newer version is available; copy your changes before reloading.",
        { exact: false }
      )
    ).toBeVisible();
    await page.getByRole("link", { name: "Leave document fixture" }).click();
    await expect(editor).toContainText("Preserve my unsaved changes");
    unavailable = true;
    await page.evaluate(() =>
      window.dispatchEvent(new Event("visibilitychange"))
    );
    await expect(
      page.getByText(
        connected
          ? "This canvas isn't available. Your unsaved edits are retained while access is checked."
          : "This document isn't available. Your unsaved edits are retained while access is checked."
      )
    ).toBeVisible({ timeout: 15_000 });
    await expect(editor).toBeHidden();
    unavailable = false;
    await page.evaluate(() =>
      window.dispatchEvent(new Event("visibilitychange"))
    );
    await expect(editor).toBeVisible();
    await expect(editor).toContainText("Preserve my unsaved changes");
    const unload = page.waitForEvent("dialog");
    const reload = page.evaluate(() => window.location.reload());
    const dialog = await unload;
    expect(dialog.type()).toBe("beforeunload");
    await dialog.dismiss();
    await reload;
    await expect(editor).toContainText("Preserve my unsaved changes");
  });
}

test("Native document create, save, history preview, restore, reload", async ({
  page,
}) => {
  let markdown = "# Initial";
  let name = "Initial";
  let version = 1;
  const versions = new Map([["drev_1", markdown]]);
  const document = () => ({
    node: {
      id: "doc_native",
      name,
      parentId: null,
      kind: "file",
      revisionId: `drev_${version}`,
      version,
      updatedAt: "2026-10-29T00:00:00.000Z",
    },
    markdown,
    draft: null,
    source: null,
  });
  const revision = (id: string) => ({
    id,
    parentRevisionId: null,
    actorId: "user_qa",
    origin: "native",
    createdAt: "2026-10-29T00:00:00.000Z",
  });
  await page.route("**/v1/documents**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const input = request.postData() ? request.postDataJSON() : null;
    if (request.method() === "POST" && path === "/v1/documents") {
      name = input.name;
      markdown = input.markdown;
      version++;
      versions.set(`drev_${version}`, markdown);
      await route.fulfill({ status: 201, json: document().node });
      return;
    }
    if (request.method() === "PUT" || path.endsWith("/restore")) {
      expect(input.expectedRevisionId).toBe(`drev_${version}`);
      markdown = path.endsWith("/restore")
        ? (versions.get(input.revisionId) ?? "")
        : input.markdown;
      version++;
      versions.set(`drev_${version}`, markdown);
    }
    if (path.endsWith("/history")) {
      await route.fulfill({
        json: { revisions: [...versions.keys()].map(revision) },
      });
      return;
    }
    if (path.includes("/revisions/")) {
      const id = path.split("/").at(-1) ?? "";
      await route.fulfill({
        json: { revision: revision(id), markdown: versions.get(id) },
      });
      return;
    }
    await route.fulfill({
      json:
        path === "/v1/documents" ? { nodes: [document().node] } : document(),
    });
  });
  await page.goto("/dev/document-sync");
  await page
    .getByRole("button", { name: "New document", exact: true })
    .first()
    .click();
  await page.getByLabel("Name", { exact: true }).fill("Created in browser");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Created in browser", exact: true })
  ).toBeVisible();
  await page.getByRole("button", { name: "Markdown", exact: true }).click();
  const editor = page.getByRole("textbox", { name: "Markdown document" });
  await editor.fill("# Created in browser\n\nEdited content");
  await expect.poll(() => markdown).toContain("Edited content");
  await page.getByRole("button", { name: "Version history" }).click();
  await page
    .getByRole("button", { name: "Saved version", exact: true })
    .first()
    .click();
  await expect(
    page.getByRole("heading", { name: "Initial", exact: true })
  ).toBeVisible();
  await page.getByRole("button", { name: "Restore this version" }).click();
  await expect(editor).toHaveText("# Initial");
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Initial", exact: true })
  ).toBeVisible();
});

for (const connected of [false, true]) {
  test(`Archive availability respects source ownership · connected=${connected}`, async ({
    page,
  }) => {
    const document = {
      node: {
        id: connected ? "doc_source" : "doc_native",
        name: "Archive check",
        parentId: null,
        kind: "file",
        revisionId: "drev_1",
        version: 1,
        updatedAt: "2026-10-29T00:00:00.000Z",
      },
      markdown: "# Archive check",
      draft: null,
      source: connected
        ? {
            provider: "slack",
            remoteId: "FTEST",
            url: "https://example.com/canvas",
            canWrite: true,
          }
        : null,
    };
    await page.route("**/v1/documents**", (route) =>
      route.fulfill({ json: document })
    );
    await page.goto(`/dev/document-sync?source=${connected}`);
    await page
      .getByRole("button", { name: "Document properties fixture", exact: true })
      .click();
    const archive = page.getByRole("button", { name: "Archive", exact: true });
    if (connected) {
      await expect(archive).toBeDisabled();
      await expect(
        page.getByText("Connected documents remain managed by their source.")
      ).toBeVisible();
    } else {
      await expect(archive).toBeEnabled();
    }
  });
}

test("Reviewed draft clears only the obsolete publish conflict message", async ({
  page,
}) => {
  const document = {
    node: {
      id: "doc_source",
      name: "Review",
      parentId: null,
      kind: "file",
      revisionId: "drev_1",
      version: 1,
      updatedAt: "2026-10-29T00:00:00.000Z",
    },
    markdown: "Remote",
    draft: {
      markdown: "Remote\n\nLocal",
      revisionId: "drev_draft1",
      baseRevisionId: "drev_1",
      generation: 1,
    },
    source: {
      provider: "slack",
      remoteId: "FTEST",
      url: "https://example.com/canvas",
      canWrite: true,
    },
  };
  const operation = {
    id: "dop_conflict",
    documentId: "doc_source",
    state: "conflict",
    nextStep: 0,
    revisionId: "drev_draft1",
    updatedAt: "2026-10-29T00:00:00.000Z",
  };
  await page.route("**/v1/documents**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/publish")) {
      document.node.revisionId = "drev_2";
      document.markdown = "Remote changed";
      await route.fulfill({ json: operation });
      return;
    }
    if (path.includes("/operations/")) {
      await route.fulfill({ json: operation });
      return;
    }
    if (path.endsWith("/draft/resolve")) {
      document.draft = {
        markdown: route.request().postDataJSON().markdown,
        revisionId: "drev_draft2",
        baseRevisionId: "drev_2",
        generation: 2,
      };
    }
    await route.fulfill({ json: document });
  });
  await page.goto("/dev/document-sync?source=true");
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await page.getByRole("button", { name: "Publish changes ↗" }).click();
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await expect(
    page.getByText("Slack changed. Review your draft.", { exact: true })
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Review changes", exact: true })
    .click();
  await page
    .getByRole("textbox", { name: "Markdown document" })
    .fill("Remote changed\n\nLocal");
  await page
    .getByRole("button", { name: "Keep reviewed draft", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Review changes", exact: true })
  ).toHaveCount(0);
  await expect(
    page.getByText("Slack changed. Review your draft.", { exact: true })
  ).toHaveCount(0);
  await expect(
    page.getByRole("textbox", { name: "Document editor" })
  ).toContainText("Remote changed");
  await expect(
    page.getByRole("textbox", { name: "Document editor" })
  ).toContainText("Local");
});
