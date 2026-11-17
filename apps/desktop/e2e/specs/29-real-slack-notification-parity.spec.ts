import { writeFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { expect, test } from "@playwright/test";
import { stackQuery } from "../../../web/e2e/support";
import { launchDesktop, signInDesktop } from "../desktop";
import { noticeTimes, watchNotices } from "../notification-hops";
import {
  connectSlack,
  importEveryChannel,
  refreshImport,
  SLACK_TIMEOUT_MS,
} from "../real-slack/connect-workspace";
import { relaySlackEvents } from "../real-slack/event-relay";
import {
  loadSlackStateIntoElectron,
  readSlackState,
  type SlackState,
  slackCookieHeader,
  slackToken,
} from "../real-slack/slack-state";

const CHANNEL = process.env.SLACK_PARITY_CHANNEL ?? "C0CBU6N0XKK";
const TEAM = process.env.SLACK_TEST_TEAM ?? "T0CB9435L4X";
const RUN = `np-${Date.now().toString(36)}`;
const SETTLE_MS = 15_000;
const STEP_GAP_MS = 1200;
const WARM_UP_EVERY_MS = 20_000;
const EDIT_AFTER_MS = 6000;

type SlackKind = "mention" | "thread" | "reaction";
type AvazalKind = "mention" | "reply" | "reaction" | "dm";

interface Expected {
  readonly activity: AvazalKind | null;
  readonly notice: "mention" | "message" | "reply" | "dm" | null;
  readonly slack: SlackKind | null;
}

const EXPECTED: Readonly<Record<string, Expected>> = {
  "reply-in-my-thread": { slack: "thread", notice: "reply", activity: "reply" },
  "unrelated-root": { slack: null, notice: "message", activity: null },
  "reply-nobody-follows": { slack: null, notice: null, activity: null },
  "thread-root": { slack: null, notice: "message", activity: null },
  "mention-in-thread": {
    slack: "mention",
    notice: "mention",
    activity: "mention",
  },
  "reply-after-thread-mention": {
    slack: "thread",
    notice: "reply",
    activity: "reply",
  },
  "root-mention": { slack: "mention", notice: "mention", activity: "mention" },
  "reply-after-root-mention": {
    slack: "thread",
    notice: "reply",
    activity: "reply",
  },
  "at-channel": { slack: "mention", notice: "mention", activity: "mention" },
  "edit-adds-mention": {
    slack: "mention",
    notice: "message",
    activity: "mention",
  },
  "reaction-on-mine": { slack: "reaction", notice: null, activity: "reaction" },
  dm: { slack: null, notice: "dm", activity: "dm" },
  "deleted-mention": { slack: null, notice: "mention", activity: null },
};

interface Sent {
  readonly channel: string;
  readonly id: string;
  readonly thread: string | null;
  readonly ts: string;
}

type SlackReply = Record<string, unknown> & {
  readonly error?: string;
  readonly ok: boolean;
};

const slackCall = async (
  method: string,
  params: Record<string, string>,
  auth: { readonly bearer: string } | { readonly state: SlackState }
): Promise<SlackReply> => {
  const headers: Record<string, string> =
    "bearer" in auth
      ? { authorization: `Bearer ${auth.bearer}` }
      : {
          cookie: slackCookieHeader(auth.state),
          "user-agent": auth.state.userAgent,
        };
  const body =
    "bearer" in auth
      ? params
      : { token: (await slackToken(auth.state)) ?? "", ...params };
  const reply = (await (
    await fetch(`https://slack.com/api/${method}`, {
      method: "POST",
      headers,
      body: new URLSearchParams(body),
    })
  ).json()) as SlackReply;
  if (!reply.ok) {
    throw new Error(`${method} failed: ${reply.error}`);
  }
  return reply;
};

interface ActivityEntry {
  readonly item: {
    readonly bundle_info?: {
      readonly payload?: {
        readonly thread_entry?: {
          readonly channel_id: string;
          readonly thread_ts: string;
          readonly latest_ts: string;
        };
      };
    };
    readonly message?: { readonly channel: string; readonly ts: string };
    readonly type: string;
  };
}

const SLACK_TYPES: Readonly<Record<string, SlackKind>> = {
  at_user: "mention",
  at_channel: "mention",
  at_everyone: "mention",
  message_reaction: "reaction",
  thread_v2: "thread",
};

test("@real-slack notifications and Activity match Slack for the same messages", async ({
  browser,
}) => {
  test.setTimeout(900_000);
  const parity = readSlackState("SLACK_PARITY_STATE");
  const jimBob = { bearer: process.env.SLACK_JIMBOB_TOKEN ?? "" };
  const tester = { state: parity };
  const me = String((await slackCall("auth.test", {}, tester)).user_id);
  const dmChannel = process.env.SLACK_PARITY_DM ?? "D0CBB0T1S07";
  const desktop = await launchDesktop();
  let relay: Awaited<ReturnType<typeof relaySlackEvents>> | undefined;
  const sent: Sent[] = [];
  const cleanup: { channel: string; ts: string; by: "jb" | "me" }[] = [];
  const post = async (
    id: string,
    by: "jb" | "me",
    text: string,
    extra: { readonly channel?: string; readonly thread?: string } = {}
  ) => {
    const channel = extra.channel ?? CHANNEL;
    const reply = await slackCall(
      "chat.postMessage",
      {
        channel,
        text: `[${RUN} ${id}] ${text}`,
        ...(extra.thread ? { thread_ts: extra.thread } : {}),
      },
      by === "jb" ? jimBob : tester
    );
    const ts = String(reply.ts);
    sent.push({ id, channel, ts, thread: extra.thread ?? null });
    cleanup.push({ channel, ts, by });
    await new Promise((done) => setTimeout(done, STEP_GAP_MS));
    return ts;
  };
  try {
    await signInDesktop(desktop, browser);
    await loadSlackStateIntoElectron(desktop.app, parity);
    const workspaceId = await test.step("connect the workspace", () =>
      connectSlack(desktop, browser, parity));
    await test.step("import every channel", () =>
      importEveryChannel(desktop, workspaceId));
    await watchNotices(desktop.app);
    relay = await relaySlackEvents({
      memberId: me,
      signingSecret: process.env.SLACK_SIGNING_SECRET ?? "",
      state: parity,
      teamId: TEAM,
      webhookUrl: `http://127.0.0.1:${process.env.PORT}/webhooks/slack/events`,
    });
    await test.step("the notification feed is live", async () => {
      let lastPost = 0;
      await expect
        .poll(
          async () => {
            if (Date.now() - lastPost > WARM_UP_EVERY_MS) {
              lastPost = Date.now();
              await post("warm-up", "jb", "feed check", { channel: dmChannel });
            }
            return (await noticeTimes(desktop.app)).some((notice) =>
              notice.body.includes(`${RUN} warm-up]`)
            );
          },
          { timeout: SLACK_TIMEOUT_MS * 2, intervals: [2000] }
        )
        .toBe(true);
      sent.length = 0;
    });

    await test.step("Jim Bob and the tester talk in Slack", async () => {
      const mine = await post("my-root", "me", "tester root");
      await post("reply-in-my-thread", "jb", "reply to tester", {
        thread: mine,
      });
      const unrelated = await post("unrelated-root", "jb", "nobody follows");
      await post("reply-nobody-follows", "jb", "quiet reply", {
        thread: unrelated,
      });
      const asked = await post("thread-root", "jb", "question");
      await post("mention-in-thread", "jb", `<@${me}> can you look`, {
        thread: asked,
      });
      await post("reply-after-thread-mention", "jb", "any update", {
        thread: asked,
      });
      const pinged = await post("root-mention", "jb", `<@${me}> heads up`);
      await post("reply-after-root-mention", "jb", "more detail", {
        thread: pinged,
      });
      await post("at-channel", "jb", "<!channel> standup");
      const edited = await post("edit-adds-mention", "jb", "draft");
      await new Promise((done) => setTimeout(done, EDIT_AFTER_MS));
      await slackCall(
        "chat.update",
        {
          channel: CHANNEL,
          ts: edited,
          text: `[${RUN} edit-adds-mention] now <@${me}>`,
        },
        jimBob
      );
      await slackCall(
        "reactions.add",
        { channel: CHANNEL, timestamp: mine, name: "tada" },
        jimBob
      );
      sent.push({
        id: "reaction-on-mine",
        channel: CHANNEL,
        ts: mine,
        thread: null,
      });
      await post("dm", "jb", "direct message", { channel: dmChannel });
      const gone = await post("deleted-mention", "jb", `<@${me}> oops`);
      await slackCall("chat.delete", { channel: CHANNEL, ts: gone }, jimBob);
    });

    const idOf = (text: string) =>
      Object.keys(EXPECTED).find((id) => text.includes(`${RUN} ${id}]`));
    const reasonOf = (title: string) => {
      if (title.includes(" replied in ")) {
        return "reply";
      }
      return title.includes(" in #") ? "channel" : "dm";
    };
    const shapeOf = (notice: Expected["notice"]) =>
      notice === "mention" || notice === "message" ? "channel" : notice;
    const shown = async () =>
      Object.fromEntries(
        (await noticeTimes(desktop.app)).flatMap((notice) => {
          const id = idOf(notice.body);
          return id === undefined ? [] : [[id, reasonOf(notice.title)]];
        })
      );
    const wantedNotices = Object.fromEntries(
      Object.entries(EXPECTED).flatMap(([id, want]) =>
        want.notice === null ? [] : [[id, shapeOf(want.notice)]]
      )
    );
    const wantedFrames = Object.fromEntries(
      Object.entries(EXPECTED).flatMap(([id, want]) =>
        want.notice === null || want.notice === "message"
          ? []
          : [[id, want.notice]]
      )
    );

    const slackNotified = () =>
      Object.fromEntries(
        (relay?.notified() ?? []).flatMap((notification) => {
          const step = sent.find((each) => each.ts === notification.ts);
          const want = step && wantedFrames[step.id];
          return step === undefined ? [] : [[step.id, want ?? "unexpected"]];
        })
      );

    await test.step("Slack itself notifies for these messages", async () => {
      await relay?.settled();
      await new Promise((done) => setTimeout(done, SETTLE_MS));
      expect.soft(slackNotified()).toEqual(wantedFrames);
    });

    await test.step("Avazal shows the same notifications", async () => {
      try {
        await expect
          .poll(
            async () => {
              await refreshImport(desktop);
              return shown();
            },
            { timeout: SLACK_TIMEOUT_MS * 2, intervals: [5000] }
          )
          .toEqual(wantedNotices);
      } catch (error) {
        const stored = await stackQuery<{ external_id: string }>(
          "select external_id from chat_messages where external_id = any($1)",
          [sent.map((step) => step.ts)]
        );
        const path = test.info().outputPath("diagnosis.json");
        writeFileSync(
          path,
          JSON.stringify(
            {
              notices: await noticeTimes(desktop.app),
              slack: slackNotified(),
              delivered: await desktop.app.evaluate(({ app }) =>
                process
                  .getBuiltinModule("node:fs")
                  .readFileSync(
                    `${app.getPath("userData")}/notices-shown.json`,
                    "utf8"
                  )
              ),
              threads: await stackQuery(
                "select root_message_id, following, source from chat_thread_states where root_message_id = any($1)",
                [sent.map((step) => step.ts)]
              ),
              rows: await stackQuery(
                "select external_id, author_external_id, thread_root_id, edited_at, reply_count, synced_at from chat_messages where external_id = any($1) order by sent_at",
                [sent.map((step) => step.ts)]
              ),
              url: desktop.window.url(),
              stored: sent.map((step) => ({
                id: step.id,
                stored: stored.some((row) => row.external_id === step.ts),
              })),
            },
            null,
            2
          )
        );
        await test.info().attach("diagnosis", { path });
        throw error;
      }
      await new Promise((done) => setTimeout(done, SETTLE_MS));
      expect(await shown()).toEqual(wantedNotices);
    });

    await test.step("Avazal Activity lists the same items", async () => {
      const page = (await desktop.window.evaluate(
        async (id) =>
          (await fetch(`/v1/chat/activity?workspaceId=${id}&tab=all`)).json(),
        workspaceId
      )) as {
        items: { kind: AvazalKind; message: { id: string } }[];
      };
      const listed = Object.fromEntries(
        sent.flatMap((step) => {
          const kinds = page.items
            .filter((entry) => entry.message.id === step.ts)
            .map((entry) => entry.kind);
          const wanted = EXPECTED[step.id]?.activity;
          if (kinds.length === 0 || !(step.id in EXPECTED)) {
            return [];
          }
          return [
            [
              step.id,
              wanted && kinds.includes(wanted) ? wanted : kinds.join(","),
            ],
          ];
        })
      );
      expect(listed).toEqual(
        Object.fromEntries(
          Object.entries(EXPECTED).flatMap(([id, want]) =>
            want.activity === null ? [] : [[id, want.activity]]
          )
        )
      );
    });

    await test.step("Slack's own Activity agrees", async () => {
      const found: Record<string, SlackKind> = {};
      for (const type of Object.keys(SLACK_TYPES)) {
        const feed = (await slackCall(
          "activity.feed",
          { mode: "chrono_reads_and_unreads", limit: "50", types: type },
          tester
        )) as unknown as { items: ActivityEntry[] };
        for (const { item } of feed.items) {
          const thread = item.bundle_info?.payload?.thread_entry;
          const covered =
            thread === undefined
              ? sent.filter(
                  (step) =>
                    step.ts === item.message?.ts &&
                    (step.id === "reaction-on-mine") ===
                      (type === "message_reaction")
                )
              : sent.filter(
                  (step) =>
                    step.thread === thread.thread_ts &&
                    step.ts <= thread.latest_ts &&
                    EXPECTED[step.id]?.slack === "thread"
                );
          for (const step of covered) {
            found[step.id] = SLACK_TYPES[type] as SlackKind;
          }
        }
      }
      expect(found).toEqual(
        Object.fromEntries(
          Object.entries(EXPECTED).flatMap(([id, want]) =>
            want.slack === null ? [] : [[id, want.slack]]
          )
        )
      );
    });

    await test.step("the dock badge counts what Slack's does", async () => {
      const slackBadge = async () => {
        const badges = (
          (await slackCall("client.counts", {}, tester)) as unknown as {
            channel_badges: Record<string, number>;
          }
        ).channel_badges;
        return {
          channels: badges.channels ?? 0,
          dms: (badges.dms ?? 0) + (badges.app_dms ?? 0),
          threadMentions: badges.thread_mentions ?? 0,
          threadUnreads: badges.thread_unreads ?? 0,
        };
      };
      const avazalBadge = () =>
        desktop.window.evaluate(async (id) => {
          const page = (await (
            await fetch(`/v1/chat/sidebar?workspaceId=${id}`)
          ).json()) as {
            rows: {
              conversation: { kind: string };
              mentions: number;
              muted: boolean;
              unread: number;
            }[];
            threads: { mentions: number; unread: number };
          };
          const direct = page.rows.filter((row) =>
            ["dm", "group", "self"].includes(row.conversation.kind)
          );
          return {
            channels: page.rows
              .filter((row) => !direct.includes(row))
              .reduce((total, row) => total + row.mentions, 0),
            dms: direct
              .filter((row) => !row.muted)
              .reduce(
                (total, row) => total + Math.max(row.unread, row.mentions),
                0
              ),
            threadMentions: page.threads.mentions,
            threadUnreads: page.threads.unread,
          };
        }, workspaceId);
      const dump = async (name: string) =>
        writeFileSync(
          test.info().outputPath(name),
          JSON.stringify(
            await stackQuery(
              `select c.external_id as channel, c.import_enabled, w.import_mode, t.root_message_id, t.last_read_message_id,
                r0.reply_count, r0.external_id is not null as has_root,
                (select count(*) from chat_messages r where r.conversation_id = t.conversation_id and r.thread_root_id = t.root_message_id
                  and r.external_id <> t.root_message_id and r.deleted_at is null) as stored
               from chat_thread_states t
               join chat_conversations c on c.id = t.conversation_id
               join chat_workspaces w on w.id = c.workspace_id
               left join chat_messages r0 on r0.conversation_id = t.conversation_id and r0.external_id = t.root_message_id
               where t.following`
            ),
            null,
            1
          )
        );
      await dump("threads-before.json");
      await expect
        .poll(
          async () => {
            const [slack, avazal] = await Promise.all([
              slackBadge(),
              avazalBadge(),
            ]);
            return isDeepStrictEqual(slack, avazal)
              ? "same"
              : JSON.stringify({ slack, avazal });
          },
          { timeout: SLACK_TIMEOUT_MS, intervals: [3000] }
        )
        .toBe("same");
    });
  } finally {
    relay?.close();
    for (const message of cleanup.reverse()) {
      await slackCall(
        "chat.delete",
        { channel: message.channel, ts: message.ts },
        message.by === "jb" ? jimBob : tester
      ).catch(() => undefined);
    }
    await desktop.app.close();
  }
});
