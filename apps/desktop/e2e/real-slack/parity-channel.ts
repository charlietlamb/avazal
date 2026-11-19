import { type Browser, expect, type Page } from "@playwright/test";
import { SLACK_TIMEOUT_MS, TEAM_ID } from "./connect-workspace";
import type { SlackState } from "./slack-state";

export const PARITY_CHANNEL_ID =
  process.env.SLACK_PARITY_CHANNEL ?? "C0CBU6N0XKK";

const OPEN_ATTEMPT_MS = 10_000;

export const openParityInAvazal = async (window: Page, workspaceId: string) => {
  let conversationId: string | undefined;
  await expect
    .poll(
      async () => {
        const sidebar = (await window.evaluate(
          async (id) =>
            (await fetch(`/v1/chat/sidebar?workspaceId=${id}`)).json(),
          workspaceId
        )) as {
          rows: { conversation: { id: string; externalId: string } }[];
        };
        conversationId = sidebar.rows.find(
          (row) => row.conversation.externalId === PARITY_CHANNEL_ID
        )?.conversation.id;
        return conversationId;
      },
      { timeout: SLACK_TIMEOUT_MS }
    )
    .toBeDefined();
  const composer = window.getByRole("textbox", {
    name: "Message #parity",
    exact: true,
  });
  await expect
    .poll(
      async () => {
        await window.goto(
          `app://avazal/chat?workspace=${workspaceId}&conversation=${conversationId}`
        );
        return composer
          .waitFor({ timeout: OPEN_ATTEMPT_MS })
          .then(() => true)
          .catch(() => false);
      },
      { timeout: SLACK_TIMEOUT_MS }
    )
    .toBe(true);
  return composer;
};

export const openParityInSlack = async (
  browser: Browser,
  parity: SlackState
) => {
  const context = await browser.newContext({
    storageState: { cookies: [...parity.cookies], origins: [] },
    userAgent: parity.userAgent,
    viewport: { width: 1280, height: 860 },
  });
  const page = await context.newPage();
  await page.goto(
    `https://app.slack.com/client/${TEAM_ID}/${PARITY_CHANNEL_ID}`
  );
  await page
    .locator("[data-qa=message_input]")
    .first()
    .waitFor({ timeout: SLACK_TIMEOUT_MS });
  return { context, page };
};
