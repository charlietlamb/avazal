import { expect, type Page } from "@playwright/test";
import { test } from "../design-test";

async function canvas(
  page: Page,
  options: {
    delay?: number;
    fail?: boolean;
    title?: string;
    markdown?: string;
    operation?: string;
  } = {}
) {
  const document = {
    node: {
      id: "doc_source",
      name: options.title ?? "Canvas stress test",
      parentId: null,
      kind: "file",
      revisionId: "drev_1",
      version: 1,
      updatedAt: "2026-10-29T00:00:00.000Z",
    },
    markdown: options.markdown ?? "Original content",
    draft: null as null | {
      markdown: string;
      revisionId: string;
      baseRevisionId: string;
      generation: number;
    },
    source: {
      provider: "slack",
      remoteId: "FTEST",
      url: "https://example.com/canvas",
      canWrite: true,
    },
  };
  let saves = 0;
  let publishes = 0;
  let fail = options.fail ?? false;
  await page.route("**/v1/documents**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/publish")) {
      publishes++;
    }
    if (path.endsWith("/publish") || path.includes("/operations/")) {
      return route.fulfill({
        json: {
          id: "dop_stress",
          documentId: "doc_source",
          state: options.operation ?? "unknown",
          nextStep: 0,
          revisionId: "drev_draft1",
          updatedAt: "2026-10-29T00:00:00.000Z",
        },
      });
    }
    if (route.request().method() === "PUT") {
      const input = route.request().postDataJSON();
      saves++;
      await new Promise((resolve) => setTimeout(resolve, options.delay ?? 0));
      if (fail) {
        return route.fulfill({ status: 500, json: { error: "offline" } });
      }
      document.draft = {
        markdown: input.markdown,
        revisionId: `drev_draft${saves}`,
        baseRevisionId: "drev_1",
        generation: saves,
      };
    }
    await route.fulfill({ json: document });
  });
  await page.goto("/dev/document-sync?source=true");
  const rich = page.getByRole("textbox", { name: "Document editor" });
  await expect(rich).toBeAttached({ timeout: 20_000 });
  return {
    rich,
    document,
    saves: () => saves,
    publishes: () => publishes,
    recover: () => {
      fail = false;
    },
  };
}

const canvasHeader = (page: Page) => page.locator(".canvas-document > header");

const publishButton = (page: Page) =>
  page.getByRole("button", { name: "Publish to Slack", exact: true });

for (const width of [375, 768, 1440]) {
  test(`Canvas header stays above the scrolling document at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await canvas(page, {
      title: "VeryLongUnbrokenCanvasTitle".repeat(12),
      markdown: Array.from(
        { length: 100 },
        (_, i) => `## Section ${i}\n\nContent 👩🏽‍💻 العربية 日本語`
      ).join("\n\n"),
    });
    const toolbar = canvasHeader(page);
    const scroll = page.locator("[data-canvas-scroll]");
    const before = await toolbar.boundingBox();
    await scroll.evaluate((el) => {
      el.scrollTop = el.scrollHeight;
    });
    await expect
      .poll(() => scroll.evaluate((el) => el.scrollTop))
      .toBeGreaterThan(100);
    const after = await toolbar.boundingBox();
    const body = await scroll.boundingBox();
    expect(after?.y).toBe(before?.y);
    expect((after?.y ?? 0) + (after?.height ?? 0)).toBeLessThanOrEqual(
      body?.y ?? 0
    );
    expect(
      await toolbar.evaluate((el) => el.scrollWidth <= el.clientWidth)
    ).toBe(true);
    await page.screenshot({
      path: `../../.audit/files-sync/screenshots/save-scroll-${width}.png`,
    });
  });
}

test("Slow save keeps newer typing through reload", async ({ page }) => {
  const state = await canvas(page, {
    delay: 1200,
    markdown: `Start\n\n${"Content\n\n".repeat(120)}`,
  });
  await page
    .getByRole("button", { name: "View Markdown source", exact: true })
    .click();
  const source = page.getByRole("textbox", { name: "Markdown document" });
  await source.fill("First revision");
  await expect(page.getByText("Saving…", { exact: true })).toBeVisible();
  await source.fill("Latest revision 👩🏽‍💻");
  await expect
    .poll(() => state.document.draft?.markdown)
    .toBe("Latest revision 👩🏽‍💻");
  await expect(source).toContainText("Latest revision 👩🏽‍💻");
  await page.reload();
  await expect(
    page.getByRole("textbox", { name: "Document editor" })
  ).toContainText("Latest revision 👩🏽‍💻");
});

test("Failed save retains content and offers an explicit retry", async ({
  page,
}) => {
  const state = await canvas(page, { fail: true });
  await state.rich.fill("Keep my unsaved changes");
  await expect(page.getByRole("button", { name: "Retry save" })).toBeVisible();
  await expect(state.rich).toContainText("Keep my unsaved changes");
  state.recover();
  await page.getByRole("button", { name: "Retry save" }).click();
  await expect(
    page.getByText("Not published to Slack", { exact: true })
  ).toBeVisible();
  await expect
    .poll(() => state.document.draft?.markdown)
    .toContain("Keep my unsaved changes");
  await expect(publishButton(page)).toBeVisible();
  expect(state.publishes()).toBe(0);
});

for (const seed of [7, 31, 101]) {
  test(`Seeded content replacement, deletion and mode switching ${seed}`, async ({
    page,
  }) => {
    const state = await canvas(page);
    let random = seed;
    const parts = [
      "## Heading",
      "- [ ] Task",
      "عربي 日本語 👩🏽‍💻",
      "---",
      "`code`",
      "[Link](https://example.com)",
      "**bold**",
      "",
    ];
    for (let round = 0; round < 5; round++) {
      const text =
        round === 4
          ? ""
          : Array.from({ length: 35 }, () => {
              random = (random * 16_807) % 2_147_483_647;
              return parts[random % parts.length];
            }).join("\n\n");
      if (
        !(await page
          .getByRole("textbox", { name: "Markdown document" })
          .isVisible())
      ) {
        await page
          .getByRole("button", { name: "View Markdown source", exact: true })
          .click();
      }
      await page.getByRole("textbox", { name: "Markdown document" }).fill(text);
      await expect.poll(() => state.document.draft?.markdown).toBe(text);
      await page
        .getByRole("button", { name: "View rendered", exact: true })
        .click();
      if (text.startsWith("---\n")) {
        await expect(
          page.getByText(
            "This document has frontmatter. Use Markdown to preserve it.",
            { exact: true }
          )
        ).toBeVisible();
        await page
          .getByRole("button", { name: "View Markdown source", exact: true })
          .click();
        await expect(
          page.getByRole("textbox", { name: "Markdown document" })
        ).toBeVisible();
        expect(state.document.draft?.markdown).toBe(text);
      } else {
        await expect(state.rich).toBeVisible();
      }
    }
    await page.reload();
    await expect(state.rich).toHaveText("");
    expect(state.saves()).toBe(5);
    expect(state.publishes()).toBe(0);
  });
}

for (const operation of ["unknown", "failed", "conflict"]) {
  test(`Publish ${operation} preserves the draft and never reports success`, async ({
    page,
  }) => {
    const state = await canvas(page, { operation });
    await state.rich.fill("My draft");
    await expect(
      page.getByText("Not published to Slack", { exact: true })
    ).toBeVisible();
    await expect
      .poll(() => state.document.draft?.markdown.trim())
      .toBe("My draft");
    expect(state.publishes()).toBe(0);
    await publishButton(page).click();
    await expect.poll(() => state.publishes()).toBe(1);
    await expect(
      page.getByText(
        {
          conflict: "Sync paused · edited in two places",
          unknown: "Sync paused · waiting for Slack confirmation",
          failed: "Saved · couldn't sync",
        }[operation] ?? "",
        { exact: true }
      )
    ).toBeVisible();
    await expect(state.rich).toContainText("My draft");
    await expect(
      page.getByText("Synced with Slack", { exact: true })
    ).toHaveCount(0);
    await expect(publishButton(page)).toHaveCount(0);
    expect(state.publishes()).toBe(1);
  });
}

test("Draft autosave keeps the editor instance, caret and scrolled position", async ({
  page,
}) => {
  const state = await canvas(page, {
    delay: 900,
    markdown: "Paragraph\n\n".repeat(150),
  });
  await state.rich.click();
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.type("Tail");
  await state.rich.evaluate((el) =>
    el.setAttribute("data-qa-instance", "retained")
  );
  const scroll = page.locator("[data-canvas-scroll]");
  const position = await scroll.evaluate((el) => el.scrollTop);
  const toolbar = await canvasHeader(page).boundingBox();
  await expect.poll(() => state.document.draft?.markdown).toContain("Tail");
  await expect(
    page.getByText("Not published to Slack", { exact: true })
  ).toBeVisible();
  expect(state.publishes()).toBe(0);
  expect(await scroll.evaluate((el) => el.scrollTop)).toBe(position);
  expect(await canvasHeader(page).boundingBox()).toEqual(toolbar);
  await expect(state.rich).toHaveAttribute("data-qa-instance", "retained");
  await page.keyboard.type(" stays here");
  await expect
    .poll(() => state.document.draft?.markdown)
    .toContain("Tail stays here");
});

test("Deleting everything and undoing after save restores the text", async ({
  page,
}) => {
  const state = await canvas(page, { markdown: "Keep this text" });
  await state.rich.click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("Backspace");
  await expect.poll(() => state.document.draft?.markdown).toBe("");
  await page.keyboard.press("ControlOrMeta+z");
  await expect(state.rich).toContainText("Keep this text");
  await expect
    .poll(() => state.document.draft?.markdown)
    .toContain("Keep this text");
});
