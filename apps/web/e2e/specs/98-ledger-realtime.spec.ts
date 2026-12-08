import { expect, type Locator, type Page, test } from "@playwright/test";
import { createChainSource, deliverChains } from "../ledger/support/chain-seed";
import { signInWithTestOrg } from "../support";

const LOADED = 60_000;
const LIVE_MS = 3000;
const LINKED_MS = 30_000;
const SCHEMES = ["light", "dark"] as const;

test.skip(
  process.env.VITE_LEDGER_API_URL !== "/api/ledger",
  "needs a live Ledger stack (E2E_LEDGER_LIVE=1)"
);
test.use({
  viewport: { width: 1440, height: 900 },
  timezoneId: "UTC",
  video: "on",
});
test.setTimeout(240_000);

const run = Date.now().toString(36);
const ME = `webhook:user:me${run}`;
const SOURCE = {
  type: "{$.type}",
  subject: "{$.subject}",
  actor: "{$.by}",
  eventKey: "rt:{$.id}",
};

interface Item {
  readonly by: string;
  readonly id: string;
  readonly requestedReviewer?: string;
  readonly subject: string;
  readonly title: string;
  readonly type: string;
}

const api = async <A>(page: Page, operation: string, data: object) => {
  const response = await page.request.post(`/api/ledger/v1/${operation}`, {
    data,
  });
  expect(response.ok(), `${operation} ${response.status()}`).toBe(true);
  return (await response.json()) as A;
};

const linkMe = async (page: Page, source: string) => {
  await deliverChains(source, `me${run}`, [
    item("me", "note.posted", `note:me${run}`, "Hello"),
  ]);
  const { people } = await api<{
    people: readonly { personId?: string; person?: string }[];
  }>(page, "people.find", { me: true });
  const personId = people[0]?.personId ?? people[0]?.person;
  await expect(async () => {
    await api(page, "people.link", { actor: ME, personId });
  }).toPass({ timeout: LINKED_MS });
};

const item = (
  id: string,
  type: string,
  subject: string,
  title: string,
  extra: Partial<Item> = {}
): Item => ({ id: `${id}${run}`, type, subject, title, by: ME, ...extra });

const stayed = (page: Page) =>
  page.evaluate(() => (window as { __stayed?: boolean }).__stayed === true);

const arrives = async (
  page: Page,
  source: string,
  batch: string,
  items: readonly Item[],
  shown: Locator
) => {
  await page.evaluate(() => {
    (window as { __stayed?: boolean }).__stayed = true;
  });
  await expect(shown).toHaveCount(0);
  const sent = Date.now();
  await deliverChains(source, `${batch}${run}`, items);
  await expect(shown).toBeVisible({ timeout: LIVE_MS * 2 });
  const ms = Date.now() - sent;
  expect(await stayed(page)).toBe(true);
  return ms;
};

const capture = async (
  page: Page,
  name: string,
  outputPath: (n: string) => string
) => {
  for (const scheme of SCHEMES) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.screenshot({ path: outputPath(`${name}-${scheme}.png`) });
  }
};

test("new events, chains, chain events and Inbox asks appear without a reload", async ({
  page,
}, info) => {
  await signInWithTestOrg(page);
  const source = await createChainSource(page, SOURCE);
  await linkMe(page, source);
  const took: Record<string, number> = {};

  await page.goto("/");
  await expect(page.getByText("Live", { exact: true })).toBeVisible({
    timeout: LOADED,
  });
  took.log = await arrives(
    page,
    source,
    "log",
    [item("deploy", "deploy.finished", "service:api", `Deployed ${run}`)],
    page.getByText(`Deployed ${run}`).first()
  );
  await capture(page, "log", (file) => info.outputPath(file));

  await page.goto("/chains");
  await expect(
    page.getByRole("heading", { level: 1, name: "Chains" })
  ).toBeVisible({ timeout: LOADED });
  const issue = `linear:RT-${run}`;
  took.chains = await arrives(
    page,
    source,
    "chain",
    [item("issue", "linear.issue.created", issue, `Realtime chain ${run}`)],
    page.getByText(`Realtime chain ${run}`).first()
  );
  await capture(page, "chains", (file) => info.outputPath(file));

  await page.getByText(`Realtime chain ${run}`).first().click();
  await expect(
    page.getByRole("heading", { name: `Realtime chain ${run}` }).first()
  ).toBeVisible({ timeout: LOADED });
  took.chain = await arrives(
    page,
    source,
    "update",
    [item("update", "linear.issue.updated", issue, `Realtime update ${run}`)],
    page.getByText(`Realtime update ${run}`).first()
  );
  await capture(page, "chain", (file) => info.outputPath(file));

  await page.goto("/inbox");
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible({
    timeout: LOADED,
  });
  took.inbox = await arrives(
    page,
    source,
    "ask",
    [
      item(
        "review",
        "github.pull_request.review_requested",
        `github:pr:rt${run}`,
        `Review realtime ${run}`,
        { by: `webhook:user:asker${run}`, requestedReviewer: ME }
      ),
    ],
    page.getByText(`Review realtime ${run}`).first()
  );
  await capture(page, "inbox", (file) => info.outputPath(file));

  await info.attach("realtime-ms.json", {
    body: JSON.stringify(took),
    contentType: "application/json",
  });
  console.log(`realtime ms ${JSON.stringify(took)}`);
});
