import { chatBoard } from "@avazal/fixtures/chat-boards";
import { MessagePage } from "@avazal/schema/chat/api/read";
import { ExternalId } from "@avazal/schema/chat/ids";
import { expect } from "@playwright/test";
import { Schema } from "effect";
import { pendingMessage } from "../../src/chat/composer/outbox/outbox";
import { fixtureConversation } from "../../src/components/dev/chat/fixtures/chat-fixture-board";
import { sceneOutbox } from "../../src/components/dev/chat/scenes/chat-composer-scenes";
import { test } from "../design-test";

for (const theme of ["light", "dark"] as const) {
  test(`lost response is checked automatically without resending · ${theme}`, async ({
    page,
  }, info) => {
    const now = new Date();
    const board = chatBoard(now);
    const source = board.conversations.find(
      (c) => c.fields.externalId === "C0DESIGN"
    );
    if (!source) {
      throw new Error("Missing design conversation");
    }
    const conversation = fixtureConversation(source);
    const entry = sceneOutbox("failed", conversation.id, now).find(
      (e) => e.status._tag === "Unconfirmed"
    );
    if (!entry) {
      throw new Error("Missing pending fixture");
    }
    const response = Schema.encodeSync(MessagePage)({
      conversation,
      members: [],
      readCursor: null,
      hasOlder: false,
      hasNewer: false,
      backfilling: false,
      messages: [
        {
          ...pendingMessage(entry, board.me),
          id: ExternalId.make("1793216400.123456"),
          sentAt: new Date(now.getTime() + 1000),
        },
      ],
    });
    let reads = 0;
    let available = false;
    let writes = 0;
    await page.route("**/v1/chat/conversations/*/messages", async (route) => {
      if (route.request().method() !== "GET") {
        writes++;
        await route.abort();
        return;
      }
      reads++;
      await route.fulfill(
        available ? { json: response } : { status: 503, body: "unavailable" }
      );
    });
    await page.emulateMedia({ colorScheme: theme });
    await page.goto(
      "/dev/chat?state=paper&conversation=chcv_c0design&composer=failed"
    );
    await expect.poll(() => reads, { timeout: 30_000 }).toBeGreaterThan(0);
    const pending = page.locator('[data-outbox="Unconfirmed"]');
    await expect(pending).toContainText(
      "Delivery not confirmed. We’ll keep checking."
    );
    await expect(
      pending.getByRole("button", { name: "Retry", exact: true })
    ).toHaveCount(0);
    await page.screenshot({ path: info.outputPath(`confirming-${theme}.png`) });
    await page.context().setOffline(true);
    await expect(pending).toContainText(
      "Waiting for connection to confirm delivery",
      { timeout: 15_000 }
    );
    available = true;
    await page.context().setOffline(false);
    await expect
      .poll(() => reads, { timeout: 20_000 })
      .toBeGreaterThanOrEqual(2);
    await expect(pending).toHaveCount(0, { timeout: 15_000 });
    expect(writes).toBe(0);
  });
}
