import { expect, type Page, test } from "@playwright/test";

const BOARD = "/dev/todo-sheet?board=grouped-by-assignee";
const TABLE = "[data-todo-sheet-frame] table";
const GROUP = '[data-design="todo-group"]';
const HEAD = 32;

interface Header {
  readonly opacity: number;
  readonly shadow: string;
  readonly top: number;
}

const open = async (page: Page, theme: "dark" | "light") => {
  await page.emulateMedia({ colorScheme: theme });
  await page.addInitScript((value) => {
    window.localStorage.setItem("theme", value);
  }, theme);
  await page.goto(BOARD, { waitUntil: "networkidle" });
  await page.locator(GROUP).first().waitFor({ timeout: 90_000 });
};

const firstGroupEnd = (page: Page) =>
  page.locator(TABLE).evaluate((table) => {
    const rows = [
      ...(table.querySelector("tbody")?.querySelectorAll("tr[data-row]") ?? []),
    ];
    return (
      (rows.at(-1)?.getBoundingClientRect().bottom ?? 0) -
      table.getBoundingClientRect().top
    );
  });

const headersAt = (page: Page, scrollTop: number) =>
  page.locator(TABLE).evaluate(async (table, y) => {
    table.scrollTop = y;
    await new Promise((done) =>
      requestAnimationFrame(() => requestAnimationFrame(done))
    );
    const origin = table.getBoundingClientRect().top;
    return [...table.querySelectorAll("tbody > tr:first-child")].map(
      (row): Header => ({
        opacity: Number(getComputedStyle(row).opacity),
        shadow: getComputedStyle(row.firstElementChild ?? row).boxShadow,
        top: row.getBoundingClientRect().top - origin,
      })
    );
  }, Math.round(scrollTop));

const visibleInBand = (headers: readonly Header[]) =>
  headers.filter(
    (header) =>
      header.opacity > 0.05 && header.top + HEAD > HEAD && header.top < HEAD * 2
  ).length;

test("the outgoing group header fades out by mid-handoff so only one header shows", async ({
  page,
}) => {
  await open(page, "dark");
  const end = await firstGroupEnd(page);
  const resting = await headersAt(page, end - HEAD * 2);
  expect(resting[0]?.opacity).toBeCloseTo(1, 1);
  for (const pushed of [16, 20, 24, 28]) {
    const headers = await headersAt(page, end - HEAD * 2 + pushed);
    expect(headers[0]?.opacity, `opacity at ${pushed}px`).toBeLessThan(0.05);
    expect(visibleInBand(headers), `headers at ${pushed}px`).toBe(1);
  }
});

test("a group header casts its shadow only while it is stuck", async ({
  page,
}) => {
  await open(page, "dark");
  const top = await headersAt(page, 0);
  expect(top.map((header) => header.shadow)).toEqual(top.map(() => "none"));
  await expect
    .poll(async () => (await headersAt(page, 120))[0]?.shadow)
    .not.toBe("none");
  const inside = await headersAt(page, 120);
  expect(inside.slice(1).map((header) => header.shadow)).toEqual(
    inside.slice(1).map(() => "none")
  );
});

for (const theme of ["dark", "light"] as const) {
  test(`mid-handoff capture, ${theme}`, async ({ page }, info) => {
    await open(page, theme);
    const end = await firstGroupEnd(page);
    await headersAt(page, end - HEAD * 2 + 12);
    const box = await page.locator(TABLE).boundingBox();
    expect(box).not.toBeNull();
    const path = info.outputPath(`group-handoff-${theme}.png`);
    await page.screenshot({
      path,
      clip: {
        x: box?.x ?? 0,
        y: box?.y ?? 0,
        width: Math.min(box?.width ?? 0, 720),
        height: 300,
      },
    });
    await info.attach(`group-handoff-${theme}`, {
      path,
      contentType: "image/png",
    });
  });
}
