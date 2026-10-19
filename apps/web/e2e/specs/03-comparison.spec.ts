import { expect, test } from "@playwright/test";
import { CORPUS } from "../corpus";
import { newestBody, openThread, visibleText } from "../support";

for (const email of CORPUS) {
  test(`${email.slug} renders the expected visible text`, async ({ page }) => {
    await openThread(page, email.tab, email.subject);
    const body = newestBody(page);
    await expect(body).toHaveAttribute(
      "data-testid",
      email.kind === "html" ? "email-frame" : "message-plain"
    );
    expect(`${await visibleText(page)}\n`).toMatchSnapshot(`${email.slug}.txt`);
    expect(
      await page.evaluate(
        () => (window as { __mailScriptRan?: boolean }).__mailScriptRan
      )
    ).toBeUndefined();
  });
}
