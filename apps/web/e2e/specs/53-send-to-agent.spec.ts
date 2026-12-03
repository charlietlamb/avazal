import { expect, test } from "@playwright/test";
import { openRun, runCard } from "../agent-chat";
import {
  CHAT_STATE,
  message,
  openChat,
  prepareChat,
  sidebarLink,
} from "../chat";

const FAKE_AGENT_KEY = "fake_e2e_key_1234";
const SOURCE = "Export script for Harbor is up. Run it against the sandbox";

test.use({ storageState: CHAT_STATE });

test.beforeAll(async ({ browser }) => {
  await prepareChat(browser);
});

for (const theme of ["dark", "light"] as const) {
  test(`Enter starts a run from Send to agent · ${theme}`, async ({
    page,
  }, info) => {
    await page.emulateMedia({ colorScheme: theme });
    await openChat(page);
    await page.evaluate(
      (key) =>
        fetch("/v1/agents/connections", {
          method: "POST",
          credentials: "include",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ _tag: "PasteKey", key, shared: false }),
        }),
      FAKE_AGENT_KEY
    );
    await page.reload();
    await sidebarLink(page, "design").click();
    const row = message(page, SOURCE);
    await row.hover();
    await row.getByRole("button", { name: "More actions" }).first().click();
    await page.getByRole("menuitem", { name: "Send to agent…" }).click();
    const prompt = page.locator("#prompt");
    await expect(prompt).toBeFocused();
    await prompt.pressSequentially("can we look into this");
    const reply = page.getByRole("switch");
    const bound = await reply.isChecked();
    await page.getByText("Reply in thread").click();
    await expect(reply).toBeChecked({ checked: !bound });
    await expect(prompt).toBeFocused();
    await page.screenshot({
      path: info.outputPath(`send-to-agent-${theme}.png`),
    });
    const started = page.waitForRequest(
      (request) =>
        request.method() === "POST" && request.url().endsWith("/v1/agents/runs")
    );
    const chatUrl = page.url();
    await prompt.press("Enter");
    expect((await started).postDataJSON()).toMatchObject({
      source: { _tag: "ChatThread" },
    });
    await expect(prompt).toHaveCount(0);
    expect(page.url()).toBe(chatUrl);
    const card = runCard(row);
    await expect(card).toHaveCount(1);
    await expect(openRun(card)).toBeVisible();
    await page.screenshot({
      path: info.outputPath(`run-under-message-${theme}.png`),
    });
  });
}
