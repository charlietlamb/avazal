import { expect } from "bun:test";
import type { IngestRequest } from "@avazal/chat/ports/chat-provider-types";
import { Database } from "@avazal/db/client";
import { chatMessage, chatReaction, chatWorkspace } from "@avazal/db/schema";
import { type Envelope, SlackFake } from "@avazal/fakes/slack/slack-fake";
import { DEFAULT_WORKSPACE } from "@avazal/fakes/slack/workspace/default-workspace";
import { toWorkspaceId } from "@avazal/schema/chat/ids";
import { signBody } from "@avazal/slack/auth/signature";
import { SLACK_PROVIDER_ID } from "@avazal/slack/transport/wire";
import { it } from "@avazal/testing/effect-test";
import { and, eq } from "drizzle-orm";
import { Array as Arr, Clock, Duration, Effect, type Layer } from "effect";
import { ChatSync } from "../../src/services/chat-sync";
import { ChatIngest } from "../../src/services/ingest/ingest";
import {
  breakEnqueue,
  connect,
  drainJobs,
  harness,
  queuedJobs,
  signed,
  takeArrivals,
  takeJobs,
} from "../harness";

const { alice, bob } = DEFAULT_WORKSPACE;
const SIGNING_SECRET = "test-signing-secret";

const workspaceIdOf = (organizationId: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const [row] = yield* Effect.promise(() =>
      db
        .select({ id: chatWorkspace.id })
        .from(chatWorkspace)
        .where(eq(chatWorkspace.organizationId, organizationId))
    );
    return toWorkspaceId(row?.id ?? "");
  });

const messageRows = (workspaceId: string, ts: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .select({ id: chatMessage.externalId })
        .from(chatMessage)
        .where(
          and(
            eq(chatMessage.workspaceId, workspaceId),
            eq(chatMessage.externalId, ts)
          )
        )
    )
  );

const reactionRows = (workspaceId: string, ts: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .select({
          emoji: chatReaction.emoji,
          member: chatReaction.memberExternalId,
        })
        .from(chatReaction)
        .where(
          and(
            eq(chatReaction.workspaceId, workspaceId),
            eq(chatReaction.messageId, ts)
          )
        )
    )
  );

const receive = (request: IngestRequest) =>
  Effect.flatMap(ChatIngest, (ingest) =>
    ingest.receive(SLACK_PROVIDER_ID, request, { trusted: false })
  );

const channelWithMessage = (id: string, text: string) =>
  Effect.gen(function* () {
    const fake = yield* SlackFake;
    const channel = yield* fake.addConversation({
      id,
      kind: "public_channel",
      name: id.toLowerCase(),
      members: [alice, bob],
    });
    yield* fake.setAutoEvents(false);
    const posted = yield* fake.post({ channel, user: bob, text });
    return { channel, posted };
  });

const forged = (request: IngestRequest, now: number) => {
  const timestamp = request.headers["x-slack-request-timestamp"];
  const signature = request.headers["x-slack-signature"];
  const rest = (name: string) =>
    Object.fromEntries(
      Object.entries(request.headers).filter(([key]) => key !== name)
    );
  const resigned = (seconds: number, rawBody: string) => ({
    rawBody,
    headers: {
      "x-slack-request-timestamp": String(seconds),
      "x-slack-signature": signBody(SIGNING_SECRET, String(seconds), rawBody),
    },
  });
  const seconds = Math.floor(now / 1000);
  return {
    "a body edited after signing": {
      ...request,
      rawBody: request.rawBody.replace("text", "txet"),
    },
    "a genuine signature over another body": {
      ...request,
      headers: {
        ...request.headers,
        "x-slack-signature": signBody(
          SIGNING_SECRET,
          timestamp ?? "",
          `${request.rawBody} `
        ),
      },
    },
    "a timestamp six minutes old": resigned(seconds - 360, request.rawBody),
    "a timestamp ten minutes ahead": resigned(seconds + 600, request.rawBody),
    "a signed timestamp swapped for a fresh one": {
      ...request,
      headers: {
        ...request.headers,
        "x-slack-request-timestamp": String(seconds + 1),
      },
    },
    "the v0 prefix changed to v1": {
      ...request,
      headers: {
        ...request.headers,
        "x-slack-signature": signature?.replace("v0=", "v1=") ?? "",
      },
    },
    "the v0 prefix removed": {
      ...request,
      headers: {
        ...request.headers,
        "x-slack-signature": signature?.replace("v0=", "") ?? "",
      },
    },
    "an upper-cased signature": {
      ...request,
      headers: {
        ...request.headers,
        "x-slack-signature": signature?.toUpperCase() ?? "",
      },
    },
    "a signature with the last character cut": {
      ...request,
      headers: {
        ...request.headers,
        "x-slack-signature": signature?.slice(0, -1) ?? "",
      },
    },
    "an empty signature": {
      ...request,
      headers: { ...request.headers, "x-slack-signature": "" },
    },
    "no signature header": { ...request, headers: rest("x-slack-signature") },
    "no timestamp header": {
      ...request,
      headers: rest("x-slack-request-timestamp"),
    },
    "no headers at all": { ...request, headers: {} },
    "an unsigned empty body": { rawBody: "", headers: {} },
    "an empty body under the signature of the real one": {
      ...request,
      rawBody: "",
    },
    "a timestamp spelled with leading zeros": {
      ...request,
      headers: {
        ...request.headers,
        "x-slack-request-timestamp": `0${timestamp}`,
      },
    },
  } satisfies Record<string, IngestRequest>;
};

const liveCase = (
  name: string,
  body: () => Effect.Effect<
    unknown,
    unknown,
    Layer.Layer.Success<ReturnType<typeof harness<never>>>
  >
) =>
  it.live(harness(true), 90_000)(name, (scope) => scope.effect("holds", body));

liveCase(
  "SR-06: forged, stale, future and malformed requests are refused as InvalidSignature and leave no trace, and the genuine request still lands afterwards",
  () =>
    Effect.gen(function* () {
      const linked = yield* connect("fuzz_signature", alice);
      yield* drainJobs();
      const workspaceId = yield* workspaceIdOf(linked.organizationId);
      const { posted } = yield* channelWithMessage(
        "C0FORGED",
        "text from the webhook"
      );
      const now = yield* Clock.currentTimeMillis;
      const genuine = signed(posted.envelope, now);
      const jobsBefore = (yield* queuedJobs).length;
      yield* takeArrivals;

      const outcomes = yield* Effect.forEach(
        Object.entries(forged(genuine, now)),
        ([name, request]) =>
          Effect.map(Effect.flip(receive(request)), (error) => [
            name,
            error._tag,
          ])
      );

      expect(outcomes.length).toBe(16);
      expect(outcomes.filter(([, tag]) => tag !== "InvalidSignature")).toEqual(
        []
      );
      expect(yield* messageRows(workspaceId, posted.ts)).toEqual([]);
      expect((yield* queuedJobs).length).toBe(jobsBefore);
      expect(yield* takeArrivals).toEqual([]);

      const landed = yield* receive(genuine);
      expect(landed.applied + landed.enqueued).toBeGreaterThanOrEqual(1);
      yield* drainJobs();
      expect(yield* messageRows(workspaceId, posted.ts)).toEqual([
        { id: posted.ts },
      ]);
    })
);

liveCase(
  "SR-06: header names in any case verify the same, and a validly signed empty body is accepted as nothing",
  () =>
    Effect.gen(function* () {
      const linked = yield* connect("fuzz_header_case", alice);
      yield* drainJobs();
      const workspaceId = yield* workspaceIdOf(linked.organizationId);
      const { posted } = yield* channelWithMessage(
        "C0HEADERS",
        "case insensitive headers"
      );
      const now = yield* Clock.currentTimeMillis;
      const request = signed(posted.envelope, now);
      const shouting = {
        rawBody: request.rawBody,
        headers: {
          "X-Slack-Signature": request.headers["x-slack-signature"],
          "X-SLACK-REQUEST-TIMESTAMP":
            request.headers["x-slack-request-timestamp"],
        },
      };
      const landed = yield* receive(shouting);
      expect(landed.applied + landed.enqueued).toBeGreaterThanOrEqual(1);
      yield* drainJobs();
      expect(yield* messageRows(workspaceId, posted.ts)).toHaveLength(1);

      const seconds = String(Math.floor(now / 1000));
      const empty = yield* receive({
        rawBody: "",
        headers: {
          "x-slack-request-timestamp": seconds,
          "x-slack-signature": signBody(SIGNING_SECRET, seconds, ""),
        },
      });
      expect(empty).toMatchObject({ applied: 0, enqueued: 0 });
    })
);

liveCase(
  "SR-01: one event re-delivered by Slack's retries at the same instant is processed once",
  () =>
    Effect.gen(function* () {
      const linked = yield* connect("fuzz_retry_parallel", alice);
      yield* drainJobs();
      const workspaceId = yield* workspaceIdOf(linked.organizationId);
      const { posted } = yield* channelWithMessage(
        "C0RETRIES",
        "delivered eight times"
      );
      const now = yield* Clock.currentTimeMillis;
      yield* takeArrivals;

      const results = yield* Effect.all(
        Arr.range(0, 7).map((retry) =>
          receive(
            retry === 0
              ? signed(posted.envelope, now)
              : signed(posted.envelope, now, retry)
          )
        ),
        { concurrency: "unbounded" }
      );
      yield* drainJobs();

      expect(
        results.filter(({ applied, enqueued }) => applied + enqueued > 0)
      ).toHaveLength(1);
      expect(yield* messageRows(workspaceId, posted.ts)).toHaveLength(1);
      expect(
        (yield* takeArrivals).filter(({ messageId }) => messageId === posted.ts)
      ).toHaveLength(1);

      const later = yield* receive(signed(posted.envelope, now, 9));
      expect(later).toMatchObject({ applied: 0, enqueued: 0 });
      expect((yield* takeArrivals).length).toBe(0);
    })
);

liveCase(
  "SR-01: a retry of an event the first delivery could not apply or queue lands once, and a later retry drops",
  () =>
    Effect.gen(function* () {
      const linked = yield* connect("fuzz_retry_after_failure", alice);
      yield* drainJobs();
      const workspaceId = yield* workspaceIdOf(linked.organizationId);
      const fake = yield* SlackFake;
      const { posted } = yield* channelWithMessage(
        "C0AFTERFAIL",
        "first delivery fails"
      );
      const now = yield* Clock.currentTimeMillis;
      yield* Effect.forEach(
        Arr.range(1, 4),
        () => fake.failNext("conversations.info", 503),
        { discard: true }
      );
      yield* breakEnqueue(true);
      const failed = yield* Effect.flip(
        receive(signed(posted.envelope, now)).pipe(
          Effect.ensuring(breakEnqueue(false))
        )
      );
      expect(failed._tag).toBe("Transient");
      expect(yield* messageRows(workspaceId, posted.ts)).toEqual([]);

      const retried = yield* receive(signed(posted.envelope, now, 1));
      expect(retried.applied + retried.enqueued).toBe(1);
      yield* drainJobs();
      const again = yield* receive(signed(posted.envelope, now, 2));
      expect(again).toMatchObject({ applied: 0, enqueued: 0 });
      yield* drainJobs();
      expect(yield* messageRows(workspaceId, posted.ts)).toHaveLength(1);
    })
);

liveCase(
  "SR-09: a live apply that takes over two seconds only enqueues the event, and the queued job lands it once",
  () =>
    Effect.gen(function* () {
      const linked = yield* connect("fuzz_slow_apply", alice);
      yield* drainJobs();
      const workspaceId = yield* workspaceIdOf(linked.organizationId);
      const fake = yield* SlackFake;
      const { posted } = yield* channelWithMessage(
        "C0SLOWAPPLY",
        "slow to apply"
      );
      const now = yield* Clock.currentTimeMillis;
      yield* takeJobs;

      yield* fake.setLatency(Duration.millis(2600));
      const received = yield* receive(signed(posted.envelope, now));
      yield* fake.setLatency(Duration.zero);

      expect(received).toMatchObject({ applied: 0, enqueued: 1 });
      const queued = yield* takeJobs;
      expect(queued.map((job) => job._tag)).toEqual(["ChatIngest"]);
      const retried = yield* receive(signed(posted.envelope, now, 1));
      expect(retried).toMatchObject({ applied: 0, enqueued: 0 });

      const sync = yield* ChatSync;
      yield* Effect.forEach(queued, sync.handle, { discard: true });
      yield* drainJobs();
      expect(yield* messageRows(workspaceId, posted.ts)).toHaveLength(1);
    })
);

liveCase(
  "SR-02: a reaction added then removed, delivered in order, leaves none",
  () =>
    Effect.gen(function* () {
      const linked = yield* connect("fuzz_reaction_order", alice);
      yield* drainJobs();
      const workspaceId = yield* workspaceIdOf(linked.organizationId);
      const { channel, posted } = yield* reactionFixture("C0INORDER");
      yield* deliverAll([posted.envelope]);
      const fake = yield* SlackFake;
      const added = yield* fake.react({
        channel,
        name: "eyes",
        ts: posted.ts,
        user: alice,
      });
      yield* deliverAll([added]);
      expect(yield* reactionRows(workspaceId, posted.ts)).toEqual([
        { emoji: "eyes", member: alice },
      ]);
      const removed = yield* fake.unreact({
        channel,
        name: "eyes",
        ts: posted.ts,
        user: alice,
      });
      yield* deliverAll([removed]);
      expect(yield* reactionRows(workspaceId, posted.ts)).toEqual([]);
    })
);

liveCase(
  "SR-02: reaction_removed delivered before reaction_added leaves the message as Slack has it, with no reaction",
  () =>
    Effect.gen(function* () {
      const linked = yield* connect("fuzz_reaction_swapped", alice);
      yield* drainJobs();
      const workspaceId = yield* workspaceIdOf(linked.organizationId);
      const { channel, posted } = yield* reactionFixture("C0SWAPPED");
      yield* deliverAll([posted.envelope]);
      const fake = yield* SlackFake;
      const added = yield* fake.react({
        channel,
        name: "eyes",
        ts: posted.ts,
        user: alice,
      });
      const removed = yield* fake.unreact({
        channel,
        name: "eyes",
        ts: posted.ts,
        user: alice,
      });
      expect((yield* fake.message(channel, posted.ts))?.reactions).toBe(
        undefined
      );
      yield* deliverAll([removed, added]);
      expect(yield* reactionRows(workspaceId, posted.ts)).toEqual([]);
    })
);

const reactionFixture = (id: string) => channelWithMessage(id, "react to me");

const deliverAll = (envelopes: readonly Envelope[]) =>
  Effect.gen(function* () {
    const now = yield* Clock.currentTimeMillis;
    yield* Effect.forEach(
      envelopes,
      (envelope) => receive(signed(envelope, now)),
      { discard: true }
    );
    yield* drainJobs();
  });
