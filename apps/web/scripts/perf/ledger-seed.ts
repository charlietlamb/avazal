import { chromium } from "@playwright/test";
import { ledger, seedBoard } from "../../e2e/ledger/inbox-scenarios-seed";
import {
  createChainSource,
  deliverChains,
  type SeedChain,
} from "../../e2e/ledger/support/chain-seed";

const BASE = process.env.E2E_WEB_URL ?? "http://www.localhost:3175";
const CHAINS = Number(process.env.PERF_CHAINS ?? 2000);
const EVENTS = Number(process.env.PERF_EVENTS ?? 20_000);
const PEOPLE = Number(process.env.PERF_PEOPLE ?? 300);
const UPDATE_MAPPING = {
  version: "v1",
  each: "$.items",
  slot: "$.id",
  eventKey: "update:{$.id}",
  type: "linear.issue.updated",
  subject: "linear:{$.issue}",
  title: "{$.title}",
  actor: "webhook:user:{$.by}",
  data: "$",
};

const browser = await chromium.launch();
const context = await browser.newContext({ baseURL: BASE });
const page = await context.newPage();
await page.goto("/");
await page.evaluate(() => fetch("/api/dev/sign-in", { method: "POST" }));
if (!process.env.PERF_SKIP_BOARD) {
  await seedBoard(page);
}
console.log("scenario board seeded");

const person = (index: number) => `person${index % PEOPLE}`;
const chains: SeedChain[] = Array.from({ length: CHAINS }, (_, index) => ({
  id: `PERF-${index}`,
  title: `Chain ${index}: retry budgets in the ingest worker`,
  by: person(index),
}));
const created = await createChainSource(page);
await deliverChains(created, "perf-chains", chains);
console.log(`seeded ${CHAINS} chains`);

const source = (
  await ledger<{ id: string }>(page, "sources.create", {
    name: "Perf updates",
    kind: "webhook",
    mapping: UPDATE_MAPPING,
    secret: "whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw",
  })
).body.id;
const updates = Array.from({ length: EVENTS }, (_, index) => ({
  id: `up-${index}`,
  issue: `PERF-${index % CHAINS}`,
  title: `Update ${index} on the ingest worker retry budget`,
  by: person(index * 7),
}));
const CHUNK = 500;
for (let start = 0; start < updates.length; start += CHUNK) {
  const chunk = updates.slice(start, start + CHUNK) as never;
  for (let attempt = 0; ; attempt += 1) {
    try {
      await deliverChains(source, `perf-updates-${start}`, chunk);
      break;
    } catch (error) {
      if (attempt === 20) {
        throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, 3000));
    }
  }
}
console.log(`seeded ${EVENTS} events`);
await browser.close();
