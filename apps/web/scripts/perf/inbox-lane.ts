import { homedir } from "node:os";
import { join } from "node:path";
import { browserSession } from "@avazal/testing/auth-session";
import { chromium } from "playwright-core";

const env = (name: string) => {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is required`);
  }
  return value;
};

const SERVER = env("BETTER_AUTH_URL");
const WEB = env("WEB_URL");
const FAKE_CONTROL = env("FAKE_CONTROL_URL");
const SIGNER = env("SIGNER_URL");
const MEDIA = env("MEDIA_DIR");
const DATABASE_URL = env("DATABASE_URL");
const EXPECTED_THREADS = Number(env("EXPECTED_THREADS"));
const RENDER_BUDGET_MS = 300;
const ARRIVAL_BUDGET_MS = 12_000;
const HEADLESS_SHELL =
  process.env.CHROMIUM_PATH ??
  join(
    homedir(),
    "Library/Caches/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell"
  );

const until = async <A>(
  probe: () => Promise<A | undefined>,
  limitMs: number
) => {
  const start = performance.now();
  for (;;) {
    const value = await probe();
    if (value !== undefined) {
      return value;
    }
    if (performance.now() - start > limitMs) {
      throw new Error("timed out");
    }
    await Bun.sleep(200);
  }
};

const failures: string[] = [];
const verdict = (passed: boolean, label: string) => {
  if (!passed) {
    failures.push(label);
  }
  return passed ? "PASS" : "FAIL";
};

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
await session.post("/api/auth/sign-up/email", {
  email: "inbox@acme.test",
  password: "correct-horse-battery",
  name: "Inbox",
});
await session.post("/api/auth/organization/create", {
  name: "Acme",
  slug: "inbox",
});
const started = await expectOk(
  "link",
  await session.post("/api/auth/oauth2/link", {
    providerId: "gmail",
    callbackURL: `${WEB}/inbox`,
  })
);
const { url } = (await started.json()) as { url: string };
await session.get(
  `/api/auth/oauth2/callback/gmail?code=inbox&state=${new URL(url).searchParams.get("state")}`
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

const delivered = (await fetch(
  `${FAKE_CONTROL}/deliver?subject=Arrived-live`
).then((response) => response.json())) as {
  historyId: number;
  internalDate: number;
};
const token = await (
  await expectOk(
    "signer",
    await fetch(
      `${SIGNER}/sign?audience=${encodeURIComponent(env("GMAIL_PUSH_AUDIENCE"))}&email=${encodeURIComponent(env("GMAIL_PUSH_SERVICE_ACCOUNT"))}`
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
process.exit(failures.length === 0 ? 0 : 1);
