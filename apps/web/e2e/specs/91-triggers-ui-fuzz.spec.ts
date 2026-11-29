import {
  type APIRequestContext,
  expect,
  type Locator,
  type Page,
  test,
} from "@playwright/test";
import { ensureFakeKey } from "../agents";
import {
  layoutScore,
  recordShifts,
  settle,
  shiftReport,
  takeShifts,
} from "../layout-shift";

const NAME_MAX = 60;
const SHIFT_TOLERANCE = 0.0002;
const EDIT_LABEL = /Edit /;
const WIDE_ROW = /W{20}/;
const NAME_HINT = /60|too long|shorter|at most/i;
const LIST_URL = /\/settings\/triggers$/;
const PREFIX = "ui-fuzz";

const HOSTILE_NAMES = {
  "zwj families": "👨‍👩‍👧‍👦".repeat(5),
  flags: "🇬🇧🇺🇸🇯🇵🇫🇷🇩🇪🇧🇷🇮🇳🇨🇦🇦🇺🇪🇸".repeat(1),
  "skin tones": "👍🏻👍🏼👍🏽👍🏾👍🏿".repeat(3),
  "emoji only": "🔥".repeat(30),
  "rtl arabic": "مرحبا بالعالم هذا اسم طويل جدا للمشغل الذي يقرأ من اليمين",
  "rtl hebrew": "שלום עולם זהו שם ארוך מאוד של טריגר שנקרא מימין לשמאל",
  "rtl override": "‮override‬ then plain text then more plain text here",
  "combining marks": "Z̷̢̛̤a̸͓͝l̵̰̈́g̶̱͒o̴̺͝ Z̷̢̛̤a̸͓͝l̵̰̈́g̶̱͒o̴̺͝",
  "max width ascii": "W".repeat(NAME_MAX),
  "max length ascii": "x".repeat(NAME_MAX),
  "no break": `${"a".repeat(30)}${"b".repeat(30)}`,
  markup: "<script>alert(1)</script><b>bold</b>{{gap:1}}",
} as const;

const TWO_HUNDRED = "n".repeat(200);

const table = (page: Page) => page.locator('[data-design="triggers-table"]');

const credentialOf = async (page: Page) => {
  const keys: { id: string; harness: string }[] = await (
    await page.request.get("/v1/agents/credentials")
  ).json();
  const key = keys.find(({ harness }) => harness === "fake");
  expect(key, "fake agent key").toBeDefined();
  return key?.id ?? "";
};

const draftOf = (name: string, credentialId: string) => ({
  name,
  scope: "personal",
  when: {
    _tag: "Message",
    conditions: [{ fieldId: "type", op: { _tag: "Is", values: ["bug"] } }],
  },
  agent: { _tag: "Connected", credentialId, targetId: "demo" },
  prompt: "Summarise the thread.",
});

const removeAll = async (request: APIRequestContext) => {
  const listed = await request.get("/v1/triggers");
  if (!listed.ok()) {
    return;
  }
  const triggers: { id: string }[] = await listed.json();
  await Promise.all(
    triggers.map(({ id }) => request.delete(`/v1/triggers/${id}`))
  );
};

const seed = async (page: Page, names: readonly string[]) => {
  const credentialId = await credentialOf(page);
  const created: { id: string; name: string }[] = [];
  for (const name of names) {
    const response = await page.request.post("/v1/triggers", {
      data: draftOf(name, credentialId),
    });
    expect(
      response.status(),
      `create ${JSON.stringify(name)}: ${await response.text()}`
    ).toBe(201);
    created.push(await response.json());
  }
  return created;
};

const NORMAL = `${PREFIX} normal`;

const rowOf = (page: Page, name: string): Locator =>
  table(page).getByRole("row", { name: new RegExp(escapeRegExp(name)) });

const escapeRegExp = (value: string) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const pageOverflow = (page: Page) =>
  page.evaluate(() => ({
    document:
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
    body: document.body.scrollWidth - document.body.clientWidth,
  }));

const tableOverflow = (page: Page) =>
  page.evaluate(() => {
    const root = document.querySelector('[data-design="triggers-table"]');
    if (root === null) {
      return [];
    }
    return [root, ...root.querySelectorAll("*")]
      .filter((node) => node.scrollWidth > node.clientWidth + 1)
      .map((node) => {
        const style = getComputedStyle(node);
        return {
          node: `${node.tagName.toLowerCase()} ${(node.textContent ?? "").slice(0, 30)}`,
          overflowX: style.overflowX,
          scroll: node.scrollWidth,
          client: node.clientWidth,
          ellipsis: style.textOverflow === "ellipsis",
        };
      });
  });

const plainNames = (count: number) =>
  Array.from({ length: count }, (_, index) => `${NORMAL} ${index}`);

const loadShifts = async (page: Page, expectedRow: string) => {
  await page.goto("/settings/triggers");
  await expect(rowOf(page, expectedRow)).toBeVisible();
  await settle(page);
  return (await takeShifts(page)).filter((shift) => !shift.hadRecentInput);
};

const nameSpanOf = (row: Locator, name: string) =>
  row.locator("span.truncate", { hasText: name.slice(0, 4) }).first();

const heightOf = async (locator: Locator) => {
  const box = await locator.boundingBox();
  expect(box, "row has a box").not.toBeNull();
  return Math.round((box?.height ?? 0) * 100) / 100;
};

test.beforeEach(async ({ page }) => {
  await recordShifts(page);
  await page.goto("/settings/triggers");
  await ensureFakeKey(page);
  await removeAll(page.request);
});

test.afterEach(async ({ page }) => {
  await removeAll(page.request);
});

test("hostile names save through the API clipped to the cap and never empty", async ({
  page,
}) => {
  const created = await seed(page, Object.values(HOSTILE_NAMES));
  for (const { name } of created) {
    expect(name.length).toBeGreaterThan(0);
    expect(name.length).toBeLessThanOrEqual(NAME_MAX);
  }
  const over = await page.request.post("/v1/triggers", {
    data: draftOf(TWO_HUNDRED, await credentialOf(page)),
  });
  expect(over.status(), "a 200 character name is refused, not stored").toBe(
    400
  );
  const listed: { name: string }[] = await (
    await page.request.get("/v1/triggers")
  ).json();
  expect(listed.map(({ name }) => name)).not.toContain(TWO_HUNDRED);
});

const fillNewTrigger = async (page: Page, name: string) => {
  await page.goto("/settings/triggers/new");
  const editor = page.locator('[data-design="trigger-editor"]');
  await editor.getByLabel("Name").fill(name);
  await editor.getByText("+ condition").click();
  await page.getByRole("menuitem", { name: "Type" }).hover();
  await page.getByRole("menuitemcheckbox", { name: "Bug" }).click();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await editor.getByRole("button", { name: "Agent" }).click();
  await page.getByRole("menuitem", { name: "Scripted" }).click();
  await editor.getByLabel("Prompt").fill("Find the cause.");
  return editor;
};

test("a 200 character name never saves and never breaks the editor", async ({
  page,
}, info) => {
  const editor = await fillNewTrigger(page, TWO_HUNDRED);
  const typed = await editor.getByLabel("Name").inputValue();
  const save = editor.getByRole("button", { name: "Save" });
  if (typed.length <= NAME_MAX) {
    await save.click();
    await expect(page).toHaveURL(LIST_URL);
  } else if (await save.isEnabled()) {
    await save.click();
    await expect(editor.getByRole("alert")).toBeVisible();
  }
  await page.screenshot({ path: info.outputPath("two-hundred.png") });
  const overflow = await pageOverflow(page);
  expect(
    overflow.document,
    "editor page has no horizontal scroll"
  ).toBeLessThanOrEqual(0);
  const stored: { name: string }[] = await (
    await page.request.get("/v1/triggers")
  ).json();
  expect(stored.map(({ name }) => name)).not.toContain(TWO_HUNDRED);
  for (const { name } of stored) {
    expect(name.length).toBeLessThanOrEqual(NAME_MAX);
  }
});

test("a 200 character name is clipped or explained, not silently refused", async ({
  page,
}) => {
  test.fail(
    true,
    "the Name input has no maxLength and Save just goes disabled with no message (trigger-editor.tsx)"
  );
  const editor = await fillNewTrigger(page, TWO_HUNDRED);
  const typed = await editor.getByLabel("Name").inputValue();
  const save = editor.getByRole("button", { name: "Save" });
  const explained = await editor
    .getByText(NAME_HINT)
    .isVisible()
    .catch(() => false);
  expect(
    typed.length <= NAME_MAX || explained || (await save.isEnabled()),
    "a name over the cap is clipped, explained, or reported on save"
  ).toBe(true);
});

for (const theme of ["light", "dark"] as const) {
  test(`UX-06: hostile names render in the table without overflow or layout shift · ${theme}`, async ({
    page,
  }, info) => {
    await page.emulateMedia({ colorScheme: theme });
    const names = [NORMAL, ...Object.values(HOSTILE_NAMES)];
    await seed(page, plainNames(names.length));
    const plain = await loadShifts(page, plainNames(1)[0] ?? NORMAL);
    await removeAll(page.request);
    await seed(page, names);

    const shifts = await loadShifts(page, NORMAL);
    expect(
      layoutScore(shifts),
      `hostile names shifted more than plain names (${layoutScore(plain)}):\n${shiftReport(shifts)}`
    ).toBeLessThanOrEqual(layoutScore(plain) + SHIFT_TOLERANCE);

    const rows = await table(page).getByRole("row").all();
    expect(rows.length).toBeGreaterThanOrEqual(names.length);

    const normalHeight = await heightOf(rowOf(page, NORMAL));
    const heights: Record<string, number> = {};
    for (const [label, name] of Object.entries(HOSTILE_NAMES)) {
      const row = table(page)
        .getByRole("row", { name: EDIT_LABEL })
        .filter({
          has: page.locator(`[aria-label="Edit ${name.replace(/"/g, '\\"')}"]`),
        });
      await expect(row, `${label} row renders`).toHaveCount(1);
      heights[label] = await heightOf(row);
    }
    for (const [label, height] of Object.entries(heights)) {
      expect(height, `${label} row height equals a normal row`).toBe(
        normalHeight
      );
    }

    const overflow = await pageOverflow(page);
    expect(
      overflow.document,
      "document has no horizontal scroll"
    ).toBeLessThanOrEqual(0);
    expect(overflow.body, "body has no horizontal scroll").toBeLessThanOrEqual(
      0
    );

    const clipped = (await tableOverflow(page)).filter(
      (entry) => !entry.ellipsis && entry.overflowX === "visible"
    );
    expect(
      clipped,
      `text spilling out of the table without an ellipsis: ${JSON.stringify(clipped)}`
    ).toEqual([]);

    const widest = nameSpanOf(
      table(page).getByRole("row", { name: WIDE_ROW }),
      HOSTILE_NAMES["max width ascii"]
    );
    const style = await widest.evaluate((node) => {
      const computed = getComputedStyle(node);
      return {
        ellipsis: computed.textOverflow === "ellipsis",
        nowrap: computed.whiteSpace === "nowrap",
        overflow: computed.overflow,
        truncated: node.scrollWidth > node.clientWidth,
      };
    });
    expect(style.ellipsis, "name uses text-overflow: ellipsis").toBe(true);
    expect(style.nowrap, "name never wraps").toBe(true);

    await page.screenshot({
      path: info.outputPath(`hostile-table-${theme}.png`),
    });
  });

  for (const [label, name] of Object.entries(HOSTILE_NAMES)) {
    test(`UX-06: the editor opens a trigger named ${label} without overflow · ${theme}`, async ({
      page,
    }, info) => {
      await page.emulateMedia({ colorScheme: theme });
      const [created] = await seed(page, [name]);
      await page.goto(`/settings/triggers/${created?.id}`);
      const editor = page.locator('[data-design="trigger-editor"]');
      await expect(editor.getByLabel("Name")).toHaveValue(name);
      await expect(page.getByText(name, { exact: true }).first()).toBeVisible();
      await settle(page);
      const overflow = await pageOverflow(page);
      expect(
        overflow.document,
        "editor page has no horizontal scroll"
      ).toBeLessThanOrEqual(0);
      const box = await editor.boundingBox();
      expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(
        page.viewportSize()?.width ?? 0
      );
      await page.screenshot({
        path: info.outputPath(
          `editor-${label.replaceAll(" ", "-")}-${theme}.png`
        ),
      });
    });
  }
}

test("a table of plain names loads with zero layout shift", async ({
  page,
}) => {
  test.fail(
    true,
    "table load shifts the Scope pill and Agent column when team and agent data resolve"
  );
  await seed(page, plainNames(Object.keys(HOSTILE_NAMES).length + 1));
  const shifts = await loadShifts(page, plainNames(1)[0] ?? NORMAL);
  expect(
    layoutScore(shifts),
    `plain table load shifted layout:\n${shiftReport(shifts)}`
  ).toBe(0);
});

for (const [label, name] of Object.entries(HOSTILE_NAMES)) {
  test(`a trigger renamed to ${label} saves through the editor and reads back unchanged`, async ({
    page,
  }) => {
    const [first] = await seed(page, [NORMAL]);
    await page.goto(`/settings/triggers/${first?.id}`);
    const editor = page.locator('[data-design="trigger-editor"]');
    await editor.getByLabel("Name").fill(name);
    await editor.getByRole("button", { name: "Save" }).click();
    await expect(page).toHaveURL(LIST_URL);
    await expect
      .poll(async () => {
        const stored: { id: string; name: string }[] = await (
          await page.request.get("/v1/triggers")
        ).json();
        return stored.find(({ id }) => id === first?.id)?.name;
      })
      .toBe(name);
  });
}
