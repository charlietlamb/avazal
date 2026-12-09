import { expect, type Locator, test } from "@playwright/test";
import { createChainSource, deliverChains } from "../ledger/support/chain-seed";
import { signInWithTestOrg } from "../support";

test.skip(
  process.env.VITE_LEDGER_API_URL !== "/api/ledger",
  "needs a live Ledger stack (E2E_LEDGER_LIVE=1)"
);
test.setTimeout(180_000);

const STATES = [
  ["Todo", "unstarted", "todo"],
  ["In Progress", "started", "doing"],
  ["Done", "completed", "done"],
  ["Todo", "unstarted", "todo"],
] as const;

const hasStatus = async (scope: Locator, label: string, icon: string) => {
  await expect(scope.getByText(label, { exact: true }).first()).toBeVisible();
  await expect(
    scope.locator(`[data-todo-status="${icon}"]`).first()
  ).toBeVisible();
};

test("a Linear move updates the chain row and detail without a reload", async ({
  page,
}, info) => {
  await signInWithTestOrg(page);
  const detail = await page.context().newPage();
  const source = await createChainSource(page, {
    type: "{$.type}",
    subject: "{$.subject}",
  });
  const title = "Prorate credits on store plan changes";
  const subject = "linear:QA-51";
  const send = (id: string, type: string, state?: string, stateType?: string) =>
    deliverChains(source, id, [
      { id, type, subject, title, state, stateType, by: "tester" },
    ]);

  await send("create-51", "linear.issue.created", "Backlog", "backlog");
  await page.goto("/chains");
  const row = page.getByRole("link", { name: new RegExp(title) });
  await expect(row).toBeVisible({ timeout: 60_000 });
  const href = await row.getAttribute("href");
  await detail.goto(new URL(href ?? "", page.url()).href);
  await expect(detail.getByRole("heading", { name: title })).toBeVisible({
    timeout: 60_000,
  });

  for (const [index, [label, type, icon]] of STATES.entries()) {
    await send(`move-51-${index}`, "linear.issue.moved", label, type);
    await hasStatus(row, label, icon);
    await hasStatus(detail.getByRole("complementary").last(), label, icon);
    if (index === 1) {
      await send("label-51", "linear.issue.labeled", "Implementing", "started");
      await hasStatus(row, "Implementing", icon);
      await send("assign-51", "linear.issue.assigned");
      await expect(
        detail.getByText("unassigned it", { exact: true })
      ).toBeVisible();
      await hasStatus(
        detail.getByRole("complementary").last(),
        "Implementing",
        icon
      );
      await hasStatus(row, "Implementing", icon);
    }
    if (index === 0) {
      for (const colorScheme of ["light", "dark"] as const) {
        await page.emulateMedia({ colorScheme });
        await row.screenshot({
          path: info.outputPath(`row-${colorScheme}.png`),
        });
      }
    }
  }
});
