import { homedir } from "node:os";
import { join } from "node:path";
import {
  browserSession,
  linkGmail,
  signUp,
} from "@avazal/testing/auth-session";
import {
  makeVerdicts,
  requiredEnv,
  until as untilEvery,
} from "@avazal/testing/lane-probe";
import { Effect } from "effect";
import { chromium } from "playwright-core";

const SERVER = requiredEnv("BETTER_AUTH_URL");
const WEB = requiredEnv("WEB_URL");
const FAKE_CONTROL = requiredEnv("FAKE_CONTROL_URL");
const SIGNER = requiredEnv("SIGNER_URL");
const MEDIA = requiredEnv("MEDIA_DIR");
const DATABASE_URL = requiredEnv("DATABASE_URL");
const EXPECTED_THREADS = Number(requiredEnv("EXPECTED_THREADS"));
const RENDER_BUDGET_MS = 300;
const ARRIVAL_BUDGET_MS = 12_000;
const HEADLESS_SHELL =
  process.env.CHROMIUM_PATH ??
  join(
    homedir(),
    "Library/Caches/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell"
  );

const { verdict, exitCode } = makeVerdicts();

const until = <A>(probe: () => Promise<A | undefined>, limitMs: number) =>
  untilEvery(probe, limitMs, 200);

const expectOk = async (label: string, response: Response) => {
  if (!response.ok && response.status !== 302) {
    throw new Error(
      `${label} returned ${response.status}: ${await response.text()}`
    );
  }
  return response;
};

const sql = (query: string) => Bun.$`psql ${DATABASE_URL} -Atc ${query}`.text();

const session = browserSession((request) => fetch(request), SERVER, WEB);
await Effect.runPromise(
  Effect.zipRight(
    signUp(session, "inbox@acme.test"),
    linkGmail(session, `${WEB}/inbox`, "inbox")
  )
);
const mailbox = await until(async () => {
  const [id, status] = (
    await sql("select id || '|' || status from mail_accounts")
  )
    .trim()
    .split("|");
  return status === "Live" ? id : undefined;
}, 120_000);
console.log(`mailbox ${mailbox} is Live`);

const browser = await chromium.launch({ executablePath: HEADLESS_SHELL });
const context = await browser.newContext({
  viewport: { width: 1280, height: 900 },
});
await context.addCookies(
  session.jar
    .header()
    .split("; ")
    .map((pair) => {
      const [name, ...value] = pair.split("=");
      return { name: name ?? "", value: value.join("="), url: WEB };
    })
);
const page = await context.newPage();

const renders: number[] = [];
for (let attempt = 0; attempt < 5; attempt += 1) {
  const begin = performance.now();
  await page.goto(`${WEB}/inbox`);
  await page.waitForFunction(
    (count) => document.querySelectorAll("[data-thread]").length >= count,
    EXPECTED_THREADS,
    { timeout: 30_000 }
  );
  renders.push(performance.now() - begin);
}
const paint = await page.evaluate(() => {
  const navigation = performance.getEntriesByType(
    "navigation"
  )[0] as PerformanceNavigationTiming;
  return {
    domContentLoaded: navigation.domContentLoadedEventEnd,
    load: navigation.loadEventEnd,
  };
});
const coldRender = renders[0] ?? Number.POSITIVE_INFINITY;
const warmRender = Math.min(...renders.slice(1));
console.log(
  `first render threads=${EXPECTED_THREADS} navigation-to-rows ms=${renders.map((ms) => ms.toFixed(0)).join(",")} cold=${coldRender.toFixed(0)} best-warm=${warmRender.toFixed(0)} domContentLoaded=${paint.domContentLoaded.toFixed(0)} budget<=${RENDER_BUDGET_MS} ${verdict(coldRender <= RENDER_BUDGET_MS, "first render")}`
);

const delivery = await fetch(`${FAKE_CONTROL}/deliver?subject=Arrived-live`);
if (!delivery.ok) {
  throw new Error(`Fake mail delivery failed: ${delivery.status}`);
}
const delivered = (await delivery.json()) as {
  historyId: number;
  internalDate: number;
};
const token = await (
  await expectOk(
    "signer",
    await fetch(
      `${SIGNER}/sign?audience=${encodeURIComponent(requiredEnv("GMAIL_PUSH_AUDIENCE"))}&email=${encodeURIComponent(requiredEnv("GMAIL_PUSH_SERVICE_ACCOUNT"))}`
    )
  )
).text();
await expectOk(
  "webhook",
  await fetch(`${SERVER}/webhooks/gmail`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      message: {
        data: Buffer.from(
          JSON.stringify({
            emailAddress: "owner@example.com",
            historyId: delivered.historyId,
          })
        ).toString("base64"),
      },
    }),
  })
);
await page
  .locator("[data-thread]")
  .first()
  .filter({ hasText: "Arrived-live" })
  .waitFor({
    timeout: ARRIVAL_BUDGET_MS,
  });
const arrival = Date.now() - delivered.internalDate;
await page.screenshot({ path: join(MEDIA, "inbox-live.png") });
console.log(
  `lane 1: new thread at the top without reload in ${arrival}ms budget<=${ARRIVAL_BUDGET_MS} ${verdict(arrival <= ARRIVAL_BUDGET_MS, "arrival")}`
);

await sql(
  `update mail_accounts set status = 'ReauthRequired' where id = '${mailbox}'`
);
await page.reload();
await page.getByText("Reconnect needed").waitFor({ timeout: 10_000 });
await page.screenshot({ path: join(MEDIA, "inbox-reauth.png") });
console.log("lane 2: reconnect prompt visible PASS");

await browser.close();
process.exit(exitCode());
