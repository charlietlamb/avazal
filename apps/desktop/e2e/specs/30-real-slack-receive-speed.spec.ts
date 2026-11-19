import { writeFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import { launchDesktop, signInDesktop } from "../desktop";
import {
  connectSlack,
  importEveryChannel,
  SLACK_TIMEOUT_MS,
  TEAM_ID,
} from "../real-slack/connect-workspace";
import { relaySlackEvents } from "../real-slack/event-relay";
import {
  openParityInAvazal,
  openParityInSlack,
  PARITY_CHANNEL_ID,
} from "../real-slack/parity-channel";
import {
  loadSlackStateIntoElectron,
  readSlackState,
  slackCookieHeader,
  slackToken,
} from "../real-slack/slack-state";

const RUN = `receive-${Date.now().toString(36)}`;
const RUNS = Number(process.env.RECEIVE_SPEED_RUNS ?? "10");
const GAP_MS = 1500;
const RECEIVE_TIMEOUT_MS = 30_000;

interface Sample {
  readonly avazalMs: number;
  readonly relayMs: number | null;
  readonly slackMs: number;
}

const jimBobPost = async (text: string) => {
  const reply = (await (
    await fetch("https://slack.com/api/chat.postMessage", {
      method: "POST",
      headers: { authorization: `Bearer ${process.env.SLACK_JIMBOB_TOKEN}` },
      body: new URLSearchParams({ channel: PARITY_CHANNEL_ID, text }),
    })
  ).json()) as { readonly ok: boolean; readonly ts?: string };
  if (!(reply.ok && reply.ts)) {
    throw new Error("Jim Bob could not post to #parity");
  }
  return reply.ts;
};

const jimBobDelete = (ts: string) =>
  fetch("https://slack.com/api/chat.delete", {
    method: "POST",
    headers: { authorization: `Bearer ${process.env.SLACK_JIMBOB_TOKEN}` },
    body: new URLSearchParams({ channel: PARITY_CHANNEL_ID, ts }),
  });

const paintedAt = (page: Page, selector: string, text: string) =>
  page.evaluate(
    ({ selector, text }) =>
      new Promise<number>((resolve) => {
        const found = () =>
          [...document.querySelectorAll(selector)].some((node) =>
            node.textContent?.includes(text)
          );
        const done = () =>
          requestAnimationFrame(() =>
            requestAnimationFrame(() => resolve(Date.now()))
          );
        if (found()) {
          done();
          return;
        }
        const observer = new MutationObserver(() => {
          if (found()) {
            observer.disconnect();
            done();
          }
        });
        observer.observe(document.body, {
          childList: true,
          subtree: true,
          characterData: true,
        });
      }),
    { selector, text }
  );

const within = <T>(work: Promise<T>) =>
  Promise.race([
    work,
    new Promise<never>((_, reject) =>
      setTimeout(
        () => reject(new Error("message never painted")),
        RECEIVE_TIMEOUT_MS
      )
    ),
  ]);

const median = (values: readonly number[]) =>
  values.length === 0
    ? null
    : Math.round(
        values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0
      );

const row = (label: string, values: readonly number[]) => ({
  stage: label,
  median: median(values),
  min: Math.min(...values),
  max: Math.max(...values),
});

test("@real-slack receives as fast as Slack web", async ({ browser }) => {
  test.skip(
    process.env.E2E_RECEIVE_SPEED !== "1",
    "set E2E_RECEIVE_SPEED=1 to benchmark incoming messages against Slack web"
  );
  test.setTimeout(900_000);
  const parity = readSlackState("SLACK_PARITY_STATE");
  const desktop = await launchDesktop();
  const posted: string[] = [];
  let slack: Awaited<ReturnType<typeof openParityInSlack>> | undefined;
  let relay: Awaited<ReturnType<typeof relaySlackEvents>> | undefined;
  try {
    await signInDesktop(desktop, browser);
    await loadSlackStateIntoElectron(desktop.app, parity);
    const { window } = desktop;
    const workspaceId = await connectSlack(desktop, browser, parity);
    await importEveryChannel(desktop, workspaceId);
    await openParityInAvazal(window, workspaceId);
    slack = await openParityInSlack(browser, parity);
    const me = (await (
      await fetch("https://slack.com/api/auth.test", {
        method: "POST",
        headers: {
          cookie: slackCookieHeader(parity),
          "user-agent": parity.userAgent,
        },
        body: new URLSearchParams({ token: (await slackToken(parity)) ?? "" }),
      })
    ).json()) as { readonly user_id: string };
    relay = await relaySlackEvents({
      memberId: me.user_id,
      signingSecret: process.env.SLACK_SIGNING_SECRET ?? "",
      state: parity,
      teamId: TEAM_ID,
      webhookUrl: `http://127.0.0.1:${process.env.PORT}/webhooks/slack/events`,
    });

    await expect(async () => {
      const text = `${RUN} warm-up ${Date.now()}`;
      const shown = paintedAt(window, "[data-message-id], article", text);
      posted.push(await jimBobPost(text));
      await within(shown);
    }).toPass({ timeout: SLACK_TIMEOUT_MS });

    const samples: Sample[] = [];
    for (let index = 0; index < RUNS; index++) {
      await window.waitForTimeout(GAP_MS);
      const text = `${RUN} message ${index}`;
      const inAvazal = paintedAt(window, "[data-message-id], article", text);
      const inSlack = paintedAt(
        slack.page,
        "[data-qa=message_container]",
        text
      );
      const sentAt = Date.now();
      const ts = await jimBobPost(text);
      posted.push(ts);
      const [avazal, web] = await within(Promise.all([inAvazal, inSlack]));
      const arrived = relay.arrivedAt(ts);
      samples.push({
        avazalMs: avazal - sentAt,
        slackMs: web - sentAt,
        relayMs: arrived === undefined ? null : arrived - sentAt,
      });
    }
    const relayed = samples.flatMap((sample) =>
      sample.relayMs === null ? [] : [sample.relayMs]
    );
    const table = [
      row(
        "Slack web shows it",
        samples.map((sample) => sample.slackMs)
      ),
      row("Slack pushes the event", relayed),
      row(
        "Avazal shows it",
        samples.map((sample) => sample.avazalMs)
      ),
      row(
        "Avazal after the push",
        samples.flatMap((sample) =>
          sample.relayMs === null ? [] : [sample.avazalMs - sample.relayMs]
        )
      ),
    ];
    console.table(table);
    const report = JSON.stringify({ table, samples }, null, 2);
    writeFileSync(test.info().outputPath("receive-speed.json"), report);
    if (process.env.RECEIVE_SPEED_OUT) {
      writeFileSync(process.env.RECEIVE_SPEED_OUT, report);
    }
  } finally {
    relay?.close();
    for (const ts of posted) {
      await jimBobDelete(ts).catch(() => undefined);
    }
    await slack?.context.close();
    await desktop.app.close();
  }
});
