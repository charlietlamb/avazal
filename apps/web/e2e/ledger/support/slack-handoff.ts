import { signBody } from "@avazal/crypto/webhooks/slack-v0";
import { expect, type Page } from "@playwright/test";
import { SLACK, slackControl } from "../../slack";
import { connectSlack, ledger } from "../inbox-scenarios-seed";
import { createChainSource, deliverChains } from "./chain-seed";

const CHANNEL = "C0ACKNOWLEDGE";
const CHANNEL_NAME = "handoff";
export const ISSUE = "OPS-417";
export const TITLE = "Prepare the handoff checklist";

export const deliverMessage = async (
  user: string,
  ts: string,
  text: string
) => {
  const timestamp = String(Math.floor(Date.now() / 1000));
  const body = JSON.stringify({
    type: "event_callback",
    api_app_id: "A0FAKEAPP",
    team_id: "T0FAKE",
    event_id: `EvHandoff${ts}`,
    event_time: Number(timestamp),
    authorizations: [{ user_id: SLACK.alice, is_bot: false }],
    event: {
      type: "message",
      channel_type: "channel",
      channel: CHANNEL,
      user,
      text,
      ts,
      event_ts: ts,
    },
  });
  const response = await fetch(
    `${process.env.AUTH_SERVER_URL}/webhooks/slack/events`,
    {
      method: "POST",
      body,
      headers: {
        "content-type": "application/json",
        "x-slack-request-timestamp": timestamp,
        "x-slack-signature": signBody(
          process.env.LEDGER_SLACK_SIGNING_SECRET ?? "",
          timestamp,
          body
        ),
      },
    }
  );
  expect(response.ok, `Slack delivery: ${response.status}`).toBe(true);
};

export const prepareHandoff = async (page: Page) => {
  await slackControl("/consent-as", { user: SLACK.alice });
  expect(
    await slackControl("/conversation", {
      id: CHANNEL,
      name: CHANNEL_NAME,
      kind: "public_channel",
      members: [SLACK.alice, SLACK.bob],
    })
  ).toEqual({ id: CHANNEL });
  await connectSlack(page);
  const sourceId = new URL(page.url()).searchParams.get("source");
  const selected = await ledger(page, "targets.set", {
    sourceId,
    ids: [CHANNEL],
  });
  expect(selected.status).toBe(200);
  const source = await createChainSource(page);
  await deliverChains(source, "handoff", [
    { id: ISSUE, title: TITLE, by: "fixture" },
  ]);
};
