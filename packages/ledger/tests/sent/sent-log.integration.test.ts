import { expect } from "bun:test";
import { Cipher } from "@avazal/crypto/sealing/cipher";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect, Layer } from "effect";
import { personOf } from "../../src/schema/person-of";
import { ME } from "../../src/triggers/destinations";
import { SlackSender } from "../../src/triggers/slack-sender";
import { fake, installWorkspace, uniqueId } from "../support/test-slack";
import { rows } from "../support/test-store";
import {
  OWNER_USER,
  senderLayer,
  triggerLayer,
} from "../triggers/trigger-support";

const layer = senderLayer.pipe(Layer.provideMerge(triggerLayer));

const connect = (org: string) =>
  Effect.gen(function* () {
    const teamId = uniqueId("T");
    const slackUserId = uniqueId("U");
    const bot = uniqueId("UBOT");
    const workspace = yield* installWorkspace(org, { teamId, bot });
    yield* installWorkspace(org, { teamId, userId: OWNER_USER, slackUserId });
    return { workspace, slackUserId };
  });

const send = (org: string, text: string, extra: object = {}) =>
  Effect.flatMap(SlackSender, (sender) =>
    sender.send({
      orgId: org,
      ownerId: personOf(OWNER_USER),
      destination: ME,
      reason: "inbox.realtime",
      refs: ["ask_1"],
      text,
      ...extra,
    })
  );

const logged = (org: string) =>
  rows<{
    id: string;
    person_id: string | null;
    reason: string;
    refs: string[];
    source_id: string;
    channel: string;
    ts: string | null;
    links: string[];
    chars: number;
    body: Uint8Array;
  }>(
    sql`select id, person_id, reason, refs, source_id, channel, ts, links, chars, body
      from ledger.bot_messages where org_id = ${org} order by sent_at, id`
  );

const opened = (org: string, row: { id: string; body: Uint8Array }) =>
  Effect.flatMap(Cipher, (cipher) =>
    cipher.open(`ledger.bot_messages:${org}:${row.id}`, row.body)
  ).pipe(
    Effect.map((bytes) => new TextDecoder().decode(bytes)),
    Effect.orDie
  );

const PERMALINK = "<https://acme.slack.com/archives/C1/p1|Open in Slack>";
const preview = (sourceId: string) => ({
  eventId: "evt_missing",
  sourceId,
  text: `> secret excerpt\n${PERMALINK}`,
});

it.live(layer)("sent log", (test) => {
  test.effect("a sent owner DM records one row sealed to the posted text", () =>
    Effect.gen(function* () {
      const org = uniqueId("org_sent_log_");
      const { workspace } = yield* connect(org);
      const text =
        "Ask is waiting\n<https://linear.app/acme/issue/ENG-1|ENG-1>";
      const sent = yield* send(org, text);
      const [row, ...rest] = yield* logged(org);
      expect(rest).toHaveLength(0);
      expect(row).toMatchObject({
        person_id: personOf(OWNER_USER),
        reason: "inbox.realtime",
        refs: ["ask_1"],
        source_id: workspace.sourceId,
        channel: sent.channel,
        ts: sent.ts,
        links: ["linear"],
        chars: text.length,
      });
      expect(yield* opened(org, row as NonNullable<typeof row>)).toBe(text);
    })
  );

  test.effect("a suppressed preview records only the plain text posted", () =>
    Effect.gen(function* () {
      const org = uniqueId("org_sent_log_");
      const { workspace } = yield* connect(org);
      yield* send(org, "Plain text only", {
        slackPreview: preview(workspace.sourceId),
      });
      const [row, ...rest] = yield* logged(org);
      expect(rest).toHaveLength(0);
      const body = yield* opened(org, row as NonNullable<typeof row>);
      expect(body).toBe("Plain text only");
      expect(body).not.toContain("secret excerpt");
      expect(body).not.toContain("slack.com");
      expect(row?.links).toEqual([]);
      const posted = fake.calls
        .filter(({ method }) => method === "chat.postMessage")
        .at(-1);
      expect(posted?.params.get("text")).toBe("Plain text only");
    })
  );

  test.effect("a failed send records nothing and its retry records one", () =>
    Effect.gen(function* () {
      const org = uniqueId("org_sent_log_");
      yield* connect(org);
      fake.handlers.set("chat.postMessage", () => ({
        body: { ok: false, error: "service_unavailable" },
      }));
      const failure = yield* Effect.flip(send(org, "First try"));
      expect(failure.retryable).toBe(true);
      expect(yield* logged(org)).toHaveLength(0);
      fake.handlers.delete("chat.postMessage");
      yield* send(org, "First try");
      const [row, ...rest] = yield* logged(org);
      expect(rest).toHaveLength(0);
      expect(yield* opened(org, row as NonNullable<typeof row>)).toBe(
        "First try"
      );
    })
  );

  test.effect("a refused send without a bot records nothing", () =>
    Effect.gen(function* () {
      const org = uniqueId("org_sent_log_");
      const failure = yield* Effect.flip(send(org, "Nobody home"));
      expect(failure.retryable).toBe(false);
      expect(yield* logged(org)).toHaveLength(0);
    })
  );
});
