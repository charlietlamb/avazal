import { expect, type Page, test } from "@playwright/test";
import { createChainSource, deliverChains } from "../ledger/support/chain-seed";
import { signInWithTestOrg } from "../support";

const LOADED = 60_000;
const STORED = 30_000;
const SHOWN_MS = 2000;
const BACKLOG = 150;

test.skip(
  process.env.VITE_LEDGER_API_URL !== "/api/ledger",
  "needs a live Ledger stack (E2E_LEDGER_LIVE=1)"
);
test.use({ viewport: { width: 1440, height: 900 }, video: "on" });
test.setTimeout(240_000);

const run = Date.now().toString(36);
const SOURCE = {
  type: "{$.type}",
  subject: "{$.subject}",
  title: "{$.title}",
  eventKey: "ret:{$.id}",
};

const backlog = (batch: string) =>
  Array.from({ length: BACKLOG }, (_, n) => ({
    id: `${batch}${n}${run}`,
    type: "note.posted",
    subject: `note:${batch}${n}${run}`,
    title: `Backlog ${n}`,
    by: `filler${run}`,
  }));

const latest = (batch: string, title: string) => [
  {
    id: `${batch}${run}`,
    type: "deploy.finished",
    subject: `service:${batch}${run}`,
    title,
    by: `deployer${run}`,
  },
];

const stored = (page: Page, subject: string) =>
  expect(async () => {
    const response = await page.request.post("/api/ledger/v1/events.search", {
      data: { subject, limit: 1 },
    });
    expect((await response.json()).items).toHaveLength(1);
  }).toPass({ timeout: STORED });

const awayAndBack = async (
  page: Page,
  source: string,
  batch: string,
  leave: () => Promise<void>,
  back: () => Promise<void>
) => {
  const title = `Returned ${batch} ${run}`;
  await leave();
  await deliverChains(source, `${batch}${run}`, backlog(batch));
  await stored(page, `note:${batch}${BACKLOG - 1}${run}`);
  await deliverChains(source, `${batch}latest${run}`, latest(batch, title));
  await stored(page, `service:${batch}${run}`);
  const started = Date.now();
  await back();
  await expect(page.getByText(title).first()).toBeVisible({
    timeout: SHOWN_MS,
  });
  return Date.now() - started;
};

const setVisible = (page: Page, visible: boolean) =>
  page.evaluate((shown) => {
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => (shown ? "visible" : "hidden"),
    });
    document.dispatchEvent(new Event("visibilitychange"));
  }, visible);

test("the Log shows what arrived while away as soon as you return or refocus", async ({
  page,
}, info) => {
  await signInWithTestOrg(page);
  const source = await createChainSource(page, SOURCE);
  await page.route("**/api/ledger/v1/events.watch", () => undefined);
  await page.goto("/log");
  await expect(page.getByText("Live", { exact: true })).toBeVisible({
    timeout: LOADED,
  });
  const nav = (label: string) =>
    page.getByRole("link", { name: label, exact: true }).first().click();

  const returned = await awayAndBack(
    page,
    source,
    "nav",
    () => nav("Chains"),
    () => nav("Log")
  );
  const refocused = await awayAndBack(
    page,
    source,
    "focus",
    () => setVisible(page, false),
    () => setVisible(page, true)
  );

  const took = { returned, refocused };
  await info.attach("log-return-ms.json", {
    body: JSON.stringify(took),
    contentType: "application/json",
  });
  console.log(`log return ms ${JSON.stringify(took)}`);
});
