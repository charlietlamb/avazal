import { expect, type Locator, type Page, test } from "@playwright/test";
import { createChainSource, deliverChains } from "../ledger/support/chain-seed";
import { signInWithTestOrg } from "../support";

test.skip(
  process.env.VITE_LEDGER_API_URL !== "/api/ledger",
  "needs a live Ledger stack (E2E_LEDGER_LIVE=1)"
);
test.use({
  storageState: { cookies: [], origins: [] },
  viewport: { width: 1440, height: 900 },
  video: { mode: "on", size: { width: 1440, height: 900 } },
});
test.setTimeout(240_000);

const LOADED = 60_000;
const OPENED = /\/chains\/wrk_[a-z0-9]+$/;
const RELATED = /^Possibly related/;
const LINK = /^Link /;
const DISMISS = /^Dismiss /;
const LINKED = /^Linked( \d+)?$/;
const REMOVE = /from this chain$/;
const started = Date.now();
const elapsed = () => String((Date.now() - started) / 1000);

interface Suggested {
  readonly confidence: number;
  readonly from: string;
  readonly rel: string;
  readonly to: string;
}

interface Decided {
  readonly decision: string;
  readonly to: string;
}

const run = Date.now().toString(36);
const linear = (n: number) => `ENG-${run}-${n}`;
const OTHERS = [
  { id: linear(1), title: "Bill long-lived AI cache writes at their own rate" },
  {
    id: linear(2),
    title:
      "Separate the cache write meter from input tokens so long-lived entries are billed on their own line of the invoice",
  },
  {
    id: linear(3),
    title: "Cache writes counted twice when the TTL is over an hour",
  },
];
const PULL = {
  id: String(Date.now() % 1_000_000),
  title: "Meter cache writes separately",
};

const post = async <A>(page: Page, operation: string, data: object) => {
  const response = await page.request.post(`/api/ledger/v1/${operation}`, {
    data,
  });
  expect(response.status()).toBeLessThan(300);
  return (await response.json()) as A;
};

const seed = async (page: Page) => {
  await signInWithTestOrg(page);
  await page.goto("/chains");
  const title = `Usage billing ${run}`;
  await deliverChains(await createChainSource(page), run, [
    { id: linear(0), title, by: run },
    ...OTHERS.map((other) => ({ ...other, by: run })),
  ]);
  await deliverChains(
    await createChainSource(page, {
      eventKey: "pull:{$.id}",
      subject: "github:autumn/autumn/pull/{$.id}",
      type: "github.pull_request.opened",
    }),
    `${run}pull`,
    [{ ...PULL, by: run }]
  );
  const row = page.getByRole("link", { name: new RegExp(title) });
  await expect(async () => {
    await page.reload();
    await expect(row).toBeVisible({ timeout: 5000 });
  }).toPass({ timeout: LOADED });
  await expect(row).toHaveAttribute("href", OPENED);
  const chainId = (await row.getAttribute("href"))?.split("/").at(-1) ?? "";
  const refs = [
    ...OTHERS.map(({ id }) => `linear:${id}`),
    `github:autumn/autumn/pull/${PULL.id}`,
  ];
  await expect(async () => {
    for (const ref of refs) {
      await post(page, "work.get", { ref, format: "concise" });
    }
  }).toPass({ timeout: LOADED });
  return { chainId, refs, from: `linear:${linear(0)}` };
};

const suggestionsFor = async (page: Page, chainId: string) => {
  const shown: { current: readonly Suggested[] } = { current: [] };
  const decided: Decided[] = [];
  await page.route("**/api/ledger/v1/work.get", async (route) => {
    const body = route.request().postDataJSON() as {
      ref: string;
      format: string;
    };
    if (body.ref !== chainId || body.format !== "concise") {
      return route.continue();
    }
    const response = await route.fetch();
    const json = await response.json();
    return route.fulfill({
      response,
      json: { ...json, suggestions: shown.current },
    });
  });
  await page.route("**/api/ledger/v1/links.decide", (route) => {
    const body = route.request().postDataJSON() as Decided;
    decided.push(body);
    shown.current = shown.current.filter(({ to }) => to !== body.to);
    return route.continue();
  });
  return { shown, decided };
};

const section = (page: Page) =>
  page.locator("section", {
    has: page.getByRole("heading", { name: RELATED }),
  });

const rows = (page: Page) => section(page).getByRole("listitem");

const leftOf = async (locator: Locator) =>
  (await locator.boundingBox())?.x ?? Number.NaN;

const linked = (page: Page) =>
  page.locator("section", { has: page.getByRole("heading", { name: LINKED }) });

const timelineEnd = async (page: Page) => {
  const last = page.locator("main ol > li").last();
  const top = (await last.boundingBox())?.y ?? 0;
  const box = await section(page).boundingBox();
  return {
    x: 0,
    y: Math.max(0, top - 60),
    width: 1440,
    height: (box?.y ?? 0) + (box?.height ?? 0) - top + 100,
  };
};

const capture = async (page: Page, name: string, whole = false) => {
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({
      path: test.info().outputPath(`${name}-${colorScheme}.png`),
      ...(whole ? {} : { clip: await timelineEnd(page) }),
    });
  }
};

test("possibly related sits in the event column and links or dismisses in place", async ({
  page,
}) => {
  const { chainId, refs, from } = await seed(page);
  const { shown, decided } = await suggestionsFor(page, chainId);
  const suggest = (...to: readonly string[]) => {
    shown.current = to.map((ref) => ({
      from,
      to: ref,
      rel: "discusses",
      confidence: 0.6,
    }));
  };

  suggest(refs[0] ?? "");
  await page.goto(`/chains/${chainId}`);
  await expect(section(page).getByRole("heading")).toHaveText(
    "Possibly related"
  );
  await expect(rows(page)).toHaveCount(1);
  const eventIcon = page
    .locator("main ol > li")
    .first()
    .getByRole("button")
    .locator("svg")
    .first();
  const suggestionIcon = rows(page).first().locator("svg").first();
  expect(await leftOf(suggestionIcon)).toBeCloseTo(await leftOf(eventIcon), 0);
  await capture(page, "one");

  suggest(...refs);
  await page.reload();
  await expect(section(page).getByRole("heading")).toHaveText(
    "Possibly related4"
  );
  await expect(rows(page)).toHaveCount(4);
  await expect(section(page)).toContainText(linear(2));
  await capture(page, "several");

  const pull = rows(page).nth(3);
  const link = pull.getByRole("button", { name: LINK });
  const dismiss = pull.getByRole("button", { name: DISMISS });
  await expect(link.locator("..")).toHaveCSS("opacity", "0");
  const before = await section(page).boundingBox();
  await pull.hover();
  await expect(link.locator("..")).toHaveCSS("opacity", "1");
  await expect(dismiss).toBeVisible();
  expect(await section(page).boundingBox()).toEqual(before);
  await capture(page, "hover");

  await page.mouse.move(0, 0);
  await rows(page).first().getByRole("link").focus();
  await page.keyboard.press("Tab");
  const firstLink = rows(page).first().getByRole("button", { name: LINK });
  await expect(firstLink).toBeFocused();
  await expect(firstLink.locator("..")).toHaveCSS("opacity", "1");
  await capture(page, "focus");

  await dismiss.click();
  await expect(page.getByText("Dismissed ")).toBeVisible();
  expect(decided.at(-1)).toMatchObject({
    decision: "reject",
    to: refs[3],
  });
  await expect(rows(page)).toHaveCount(3, { timeout: 15_000 });

  const joined = linked(page).locator(".group", { hasText: linear(1) });
  await expect(joined).toHaveCount(0);
  await expect(page.getByText("Linked by you")).toHaveCount(0);
  test.info().annotations.push({ type: "link", description: elapsed() });
  await firstLink.focus();
  await page.keyboard.press("Enter");
  await expect(joined).toBeVisible({ timeout: 500 });
  await expect(rows(page)).toHaveCount(2, { timeout: 500 });
  await expect(page.getByText(`Linked ${linear(1)}`)).toBeVisible();
  expect(decided.at(-1)).toMatchObject({ decision: "confirm", to: refs[0] });
  await expect(section(page).getByRole("heading")).toHaveText(
    "Possibly related2"
  );
  await page.waitForTimeout(2500);
  await expect(joined).toBeVisible();
  await capture(page, "linked", true);

  await joined.hover();
  const unlink = joined.getByRole("button", { name: REMOVE });
  await expect(unlink).toBeVisible();
  await capture(page, "unlink", true);
  await unlink.click();
  await expect(page.getByText("Removed from this chain")).toBeVisible();
  expect(decided.at(-1)).toMatchObject({ decision: "reject", to: refs[0] });
  await expect(joined).toHaveCount(0, { timeout: 15_000 });
  await page.waitForTimeout(1000);
  test.info().annotations.push({ type: "end", description: elapsed() });
});
