import {
  expect,
  type Page,
  type Request,
  type TestInfo,
  test,
} from "@playwright/test";
import type { ServerOutput } from "@/ledger/api/contract/server-operations";
import { ledger } from "../ledger/inbox-scenarios-seed";
import {
  deliverMessage,
  ISSUE,
  prepareHandoff,
  TITLE,
} from "../ledger/support/slack-handoff";
import { SLACK, SLACK_CONTROL } from "../slack";

const ASK = "can you acknowledge the handoff checklist?";
const ASK_TEXT = /can you acknowledge the handoff checklist\?/i;
const REPLY = "Sure, will do";
const CHAIN_PATH = /^\/chains\/wrk_/;
const DARK = /\bdark\b/;
const WAIT_MS = 45_000;
const SIX_MINUTES = 6 * 60;

test.skip(
  process.env.VITE_LEDGER_API_URL !== "/api/ledger" || !SLACK_CONTROL,
  "needs a live Ledger stack with the Slack fake (E2E_LEDGER_LIVE=1 E2E_SLACK_PORT)"
);
test.use({ viewport: { width: 1440, height: 900 }, timezoneId: "UTC" });
test.setTimeout(180_000);

const capture = async (page: Page, state: string, info: TestInfo) => {
  for (const scheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    const root = expect(page.locator("html"));
    if (scheme === "dark") {
      await root.toHaveClass(DARK);
    } else {
      await root.not.toHaveClass(DARK);
    }
    const name = `${state}-${scheme}.png`;
    const path = info.outputPath(name);
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path, animations: "disabled" });
    await info.attach(name, { path, contentType: "image/png" });
  }
};

test("a top-level Slack acknowledgement clears Inbox live and joins the same chain", async ({
  page,
}, info) => {
  await page.addInitScript(() => localStorage.removeItem("theme"));
  await prepareHandoff(page);
  await page.goto("/chains");
  await expect(page.getByRole("link", { name: new RegExp(TITLE) })).toBeVisible(
    {
      timeout: WAIT_MS,
    }
  );
  const askTime = Math.floor(Date.now() / 1000) - SIX_MINUTES - 60;
  await deliverMessage(
    SLACK.bob,
    `${askTime}.000001`,
    `<@${SLACK.alice}> ${ASK}`
  );

  await page.goto("/inbox");
  const askRow = page.getByRole("link", { name: ASK_TEXT });
  await expect(askRow).toBeVisible({ timeout: WAIT_MS });
  await askRow.click();
  const main = page.getByRole("main");
  await main.getByRole("button", { name: "Link to a chain" }).click();
  await page.getByRole("menuitem", { name: new RegExp(TITLE) }).click();
  const chain = main.getByRole("link", { name: ISSUE, exact: true }).first();
  await expect(chain).toHaveAttribute("href", CHAIN_PATH);
  const chainPath = await chain.getAttribute("href");
  const askPath = await askRow.getAttribute("href");
  await expect(askRow).toBeVisible();
  await capture(page, "inbox-before-reply", info);

  const reloads: string[] = [];
  const recordDocumentLoad = (request: Request) => {
    if (request.isNavigationRequest() && request.frame() === page.mainFrame()) {
      reloads.push(request.url());
    }
  };
  page.on("request", recordDocumentLoad);
  await deliverMessage(SLACK.alice, `${askTime + SIX_MINUTES}.000001`, REPLY);
  await expect(askRow).toContainText("Cleared ·", { timeout: WAIT_MS });
  await expect(askRow).toContainText("replied");
  await expect(
    page.getByRole("button", { name: "Undo", exact: true })
  ).toBeVisible();
  expect(reloads).toEqual([]);
  page.off("request", recordDocumentLoad);
  await capture(page, "inbox-after-reply", info);

  const ask = new URL(askPath ?? "", page.url()).searchParams.get("open");
  const resolved = await ledger<ServerOutput<"inbox.get">>(page, "inbox.get", {
    ask,
  });
  expect(resolved.status).toBe(200);
  expect(resolved.body.item).toMatchObject({
    stage: "done",
    cause: { _tag: "resolved", by: "answered", judged: true },
    chain: { key: ISSUE },
  });
  await page.goto(askPath ?? "");
  await expect(chain).toHaveAttribute("href", chainPath ?? "");
  await chain.click();
  await expect(page).toHaveURL((url) => url.pathname === chainPath);
  await expect(main.getByRole("heading", { name: TITLE })).toBeVisible();
  const timeline = main.getByRole("list").filter({ hasText: ASK_TEXT });
  await expect(timeline.getByText(ASK_TEXT)).toBeVisible();
  await expect(timeline.getByText(REPLY, { exact: true })).toBeVisible();
  await capture(page, "chain-with-reply", info);

  await page.goto("/inbox");
  await page.getByRole("button", { name: "Cleared today" }).click();
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(askRow).not.toContainText("Cleared ·");
  await expect
    .poll(async () => {
      const restored = await ledger<ServerOutput<"inbox.get">>(
        page,
        "inbox.get",
        { ask }
      );
      return restored.body.item.stage;
    })
    .toBe("needsYou");
});
