import { expect } from "@playwright/test";
import { test } from "../design-test";

for (const theme of ["light", "dark"] as const) {
  test(`Files drop across the conversation without changing the draft · ${theme}`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: theme });
    await page.goto("/dev/chat?state=types&conversation=chcv_c0types");
    const editor = page.locator('[contenteditable="true"]').first();
    await expect
      .poll(
        () =>
          editor.evaluate((element) =>
            Object.keys(element).some((key) => key.startsWith("__reactProps"))
          ),
        { timeout: 30_000 }
      )
      .toBe(true);
    await editor.fill("Keep this draft");
    const target = page.locator("[data-chat-dropzone]").first();
    const overlay = page.locator("[data-file-drop-overlay]");
    const text = await page.evaluateHandle(() => {
      const data = new DataTransfer();
      data.setData("text/plain", "a dragged link");
      return data;
    });
    await target.dispatchEvent("dragover", { dataTransfer: text });
    await expect(overlay).toHaveCount(0);
    const files = await page.evaluateHandle(() => {
      const data = new DataTransfer();
      data.items.add(
        new File(["example"], "proposal.txt", { type: "text/plain" })
      );
      data.items.add(
        new File(["another"], "notes.txt", { type: "text/plain" })
      );
      return data;
    });
    await target.dispatchEvent("dragover", { dataTransfer: files });
    await expect(overlay).toBeVisible();
    expect(await overlay.boundingBox()).toEqual(await target.boundingBox());
    await page.screenshot({ path: `/tmp/file-drop-${theme}.png` });
    await target.dispatchEvent("dragleave", { relatedTarget: null });
    await expect(overlay).toHaveCount(0);
    await target.dispatchEvent("dragover", { dataTransfer: files });
    await target.dispatchEvent("drop", { dataTransfer: files });
    await expect(overlay).toHaveCount(0);
    await expect(editor).toHaveText("Keep this draft");
    await expect(
      page.getByRole("button", { name: "Remove proposal.txt", exact: true })
    ).toHaveCount(1);
    await expect(
      page.getByRole("button", { name: "Remove notes.txt", exact: true })
    ).toHaveCount(1);
  });
}

test("Thread drops stay in the reply composer and cancellation clears the overlay", async ({
  page,
}) => {
  await page.goto("/dev/chat?conversation=chcv_c0design&composer=thread");
  const editor = page.locator('[contenteditable="true"]').first();
  await expect
    .poll(
      () =>
        editor.evaluate((element) =>
          Object.keys(element).some((key) => key.startsWith("__reactProps"))
        ),
      { timeout: 30_000 }
    )
    .toBe(true);
  await page
    .getByRole("navigation", { name: "Preview states" })
    .getByRole("link", { name: "thread", exact: true })
    .click();
  const thread = page.getByRole("complementary", {
    name: "Thread",
    exact: true,
  });
  await expect(thread).toBeVisible();
  const files = await page.evaluateHandle(() => {
    const data = new DataTransfer();
    data.items.add(new File(["reply"], "reply.txt", { type: "text/plain" }));
    return data;
  });
  await thread.dispatchEvent("dragover", { dataTransfer: files });
  await expect(thread.locator("[data-file-drop-overlay]")).toBeVisible();
  await expect(page.locator("[data-file-drop-overlay]")).toHaveCount(1);
  await page.evaluate(() => window.dispatchEvent(new DragEvent("dragend")));
  await expect(page.locator("[data-file-drop-overlay]")).toHaveCount(0);
  await thread.dispatchEvent("dragover", { dataTransfer: files });
  await thread.dispatchEvent("drop", { dataTransfer: files });
  await expect(
    thread.getByRole("button", { name: "Remove reply.txt", exact: true })
  ).toHaveCount(1);
  await expect(
    page
      .locator("section[data-chat-dropzone]")
      .getByRole("button", { name: "Remove reply.txt", exact: true })
  ).toHaveCount(0);
});
