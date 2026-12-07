import { expect, type Page, test } from "@playwright/test";
import { openLedger } from "../ledger/support/ledger-page";
import { mockOnly } from "../ledger/support/tier";

const ASK = "ask_01mailglobexcheckout000000";
const SUBJECT = "Checkout is broken since yesterday";
const BODY = /checkout hangs on the spinner/;
const ABOUT_SUBJECT = new RegExp(`Dana emailed about.*${SUBJECT}`);

const main = (page: Page) => page.locator("main");

mockOnly();
test.use({ viewport: { width: 1440, height: 900 }, timezoneId: "UTC" });

test("a customer's email shows on its chain, in the Inbox and the Log", async ({
  page,
}) => {
  await openLedger(page, "/chains/ENG-409");
  await expect(main(page).getByText(ABOUT_SUBJECT)).toBeVisible();
  await expect(main(page).getByText(BODY)).toBeVisible();
  await openLedger(page, `/inbox?open=${ASK}`);
  await expect(
    main(page).getByRole("heading", { name: SUBJECT })
  ).toBeVisible();
  await openLedger(page, "/");
  await expect(main(page).getByText(SUBJECT).first()).toBeVisible();
});

for (const scheme of ["light", "dark"] as const) {
  test(`gmail screenshots ${scheme}`, async ({ page }, info) => {
    await page.emulateMedia({ colorScheme: scheme });
    const shoot = async (
      path: string,
      name: string,
      ready: RegExp | string
    ) => {
      await openLedger(page, path);
      await expect(main(page).getByText(ready).first()).toBeVisible();
      await page.screenshot({ path: info.outputPath(`${name}-${scheme}.png`) });
    };
    await shoot("/sources?view=list", "sources", "Gmail · charlie@autumn.dev");
    await shoot("/chains/ENG-409", "chain", BODY);
    await shoot(`/inbox?open=${ASK}`, "inbox", BODY);
    await shoot("/", "log", SUBJECT);
  });
}
