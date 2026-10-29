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
    await page.getByRole("button", { name: "Markdown", exact: true }).click();
    const editor = page.getByRole("textbox", { name: "Markdown document" });
    await editor.fill("# Persistence\n\nSaved after debounce 👩🏽‍💻");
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
