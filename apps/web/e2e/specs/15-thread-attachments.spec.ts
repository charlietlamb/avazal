import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { Client } from "pg";
import { openThread, toasts } from "../support";

const AGENDA = "Agenda: pilot numbers, pipeline, next steps.";
const DOWNLOAD_AGENDA = /Download agenda\.txt/;
const DOWNLOAD_REPORT = /Download pilot-report-week-6\.pdf/;

const draftAttachments = async (subject: string) => {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    const { rows } = await client.query<{
      attachments: { filename: string }[];
    }>(
      "SELECT d.attachments FROM mail_drafts d JOIN mail_threads t ON t.id = d.thread_id WHERE t.subject = 'Re: ' || $1",
      [subject]
    );
    return rows.flatMap(({ attachments }) =>
      attachments.map(({ filename }) => filename)
    );
  } finally {
    await client.end();
  }
};

const composeSubjects = async (subject: string) => {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    const { rows } = await client.query<{ subject: string }>(
      "SELECT subject FROM mail_compose_drafts WHERE subject = $1",
      [subject]
    );
    return rows.map((row) => row.subject);
  } finally {
    await client.end();
  }
};

test("a reply keeps its attachment across reload, sends it, and the sent copy downloads", async ({
  page,
}) => {
  await openThread(page, "needs_reply", "Partner meeting next week?");
  await page.getByRole("button", { name: "Keep" }).click();
  const draft = page.getByRole("region", { name: "Draft" });
  await expect(
    draft.getByRole("button", { name: "Attach files" })
  ).toBeVisible();
  await draft.locator("input[type=file]").setInputFiles({
    name: "agenda.txt",
    mimeType: "text/plain",
    buffer: Buffer.from(AGENDA),
  });
  const chip = draft
    .getByRole("list", { name: "Attachments" })
    .getByRole("listitem")
    .filter({ hasText: "agenda.txt" });
  await expect(chip.getByText("44 B", { exact: true })).toBeVisible({
    timeout: 20_000,
  });
  await expect
    .poll(() => draftAttachments("Partner meeting next week?"), {
      timeout: 10_000,
    })
    .toEqual(["agenda.txt"]);

  await page.reload();
  await expect(
    page
      .getByRole("region", { name: "Draft" })
      .getByRole("listitem")
      .filter({ hasText: "agenda.txt" })
  ).toBeVisible();

  await page.getByRole("button", { name: "Send", exact: true }).click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Send anyway" })
    .click();
  const sent = page
    .locator("section[data-message]")
    .filter({ has: page.getByRole("button", { name: DOWNLOAD_AGENDA }) })
    .last();
  await expect(sent.locator("time")).toBeVisible({ timeout: 30_000 });

  const downloading = page.waitForEvent("download");
  await sent.getByRole("button", { name: DOWNLOAD_AGENDA }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe("agenda.txt");
  expect(await readFile(await download.path(), "utf8")).toBe(AGENDA);
});

test("received attachments are listed and a missing one explains itself", async ({
  page,
}) => {
  await openThread(page, "other", "Pilot report and raw export");
  const files = page.getByRole("list", { name: "Attachments" });
  await expect(files.getByRole("button")).toHaveText([
    "PDFpilot-report-week-6.pdf471 KB",
    "XLSXraw-export.xlsx90 KB",
    "TXTnotes.txt82 B",
  ]);
  await files.getByRole("button", { name: DOWNLOAD_REPORT }).click();
  await expect(toasts(page)).toContainText("This isn't here anymore");
});

test("forwarding opens compose with the message quoted under a forwarded header", async ({
  page,
}) => {
  await openThread(page, "needs_reply", "Board deck feedback");
  await page.keyboard.press("f");
  await expect(page.getByPlaceholder("What's this about?")).toHaveValue(
    "Fwd: Board deck feedback"
  );
  const body = await page
    .getByRole("textbox", { name: "Message" })
    .inputValue();
  expect(body.split("\n").slice(0, 4)).toEqual([
    "",
    "",
    "---------- Forwarded message ---------",
    "From: Ana Ruiz <ana@northwind.vc>",
  ]);
  expect(body).toContain("Left comments on slides 4 and 9.");
  await expect(page.getByLabel("To", { exact: true })).toBeFocused();

  await page.keyboard.press("Escape");
  await expect(page.getByRole("textbox", { name: "Message" })).toHaveCount(0);
  expect(await composeSubjects("Fwd: Board deck feedback")).toEqual([]);

  await openThread(page, "needs_reply", "Board deck feedback");
  await page.keyboard.press("f");
  await page.getByLabel("To", { exact: true }).fill("sam@avazal.com");
  await page.getByLabel("To", { exact: true }).press("Enter");
  await expect
    .poll(() => composeSubjects("Fwd: Board deck feedback"), {
      timeout: 10_000,
    })
    .toEqual(["Fwd: Board deck feedback"]);
});

test("leaving with an unsaved edit asks before the page unloads", async ({
  page,
}) => {
  await openThread(page, "needs_reply", "Board deck feedback");
  await page.keyboard.press("c");
  await page.getByRole("textbox", { name: "Message" }).fill("Half a thought");
  const asked = new Promise<string>((resolve) => {
    page.once("dialog", async (dialog) => {
      resolve(dialog.type());
      await dialog.dismiss();
    });
  });
  await page.evaluate(() => window.location.reload());
  expect(await asked).toBe("beforeunload");
  await expect(page.getByRole("textbox", { name: "Message" })).toHaveValue(
    "Half a thought"
  );
});
