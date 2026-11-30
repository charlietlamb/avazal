import { expect } from "bun:test";
import { ChatIngest } from "@avazal/chat-sync/services/ingest/ingest";
import { Database } from "@avazal/db/client";
import { agentRun } from "@avazal/db/schema";
import { SlackFake } from "@avazal/fakes/slack/slack-fake";
import { SLACK_PROVIDER_ID } from "@avazal/slack/transport/wire";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Effect } from "effect";
import { ChatApiHarness } from "./chat-read-harness";
import { connectSlack, SLACK } from "./chat-write-harness";

const AGENT = "U0CLAUDE";
const SESSION_URL = "https://claude.ai/code/session_inline1";

const richText = (...elements: readonly object[]) => [
  {
    type: "rich_text",
    block_id: "b0",
    elements: [{ type: "rich_text_section", elements }],
  },
];

const runUrlsOf = (organizationId: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const rows = yield* Effect.promise(() =>
      db
        .select({ url: agentRun.externalUrl })
        .from(agentRun)
        .where(eq(agentRun.organizationId, organizationId))
    );
    return rows.map((row) => row.url);
  });

it.live(ChatApiHarness, 120_000)("ingest announcements", (it) => {
  it.effect("an app's thread reply is announced on the inline path", () =>
    Effect.gen(function* () {
      const fake = yield* SlackFake;
      const { organizationId, memberId } = yield* connectSlack("announce");
      yield* fake.addUser({
        id: AGENT,
        name: "claude",
        realName: "Claude",
        isBot: true,
      });
      yield* fake.join({ channel: SLACK.general, user: AGENT });
      yield* fake.setAutoEvents(false);
      const asked = yield* fake.post({
        channel: SLACK.general,
        user: memberId,
        text: "fix the flaky login test",
        blocks: richText(
          { type: "user", user_id: AGENT },
          { type: "text", text: " fix the flaky login test" }
        ),
      });
      const answered = yield* fake.reply({
        channel: SLACK.general,
        user: AGENT,
        threadTs: asked.ts,
        text: SESSION_URL,
        blocks: richText({ type: "link", url: SESSION_URL }),
        extra: {
          bot_id: "B0CLAUDE",
          app_id: "A0CLAUDE",
          bot_profile: {
            id: "B0CLAUDE",
            name: "Claude",
            icons: {},
            deleted: false,
          },
        },
      });
      const ingest = yield* ChatIngest;
      yield* Effect.forEach(
        [asked.envelope, answered.envelope],
        (envelope) =>
          ingest.receive(
            SLACK_PROVIDER_ID,
            { headers: {}, rawBody: JSON.stringify(envelope) },
            { trusted: true }
          ),
        { discard: true }
      );

      expect(yield* runUrlsOf(organizationId)).toEqual([SESSION_URL]);
    }).pipe(Effect.scoped)
  );
});
