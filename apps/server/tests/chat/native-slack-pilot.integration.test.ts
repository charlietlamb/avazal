import { expect } from "bun:test";
import { RunWatcherLive } from "@avazal/agents/services/run-watcher";
import { Triggers } from "@avazal/ambient/services/triggers";
import { Database } from "@avazal/db/client";
import { agentRun, chatAccount } from "@avazal/db/schema";
import { SlackFake } from "@avazal/fakes/slack/slack-fake";
import { NativeProgress } from "@avazal/schema/ambient/triggers/native-slack";
import { SlackMemberId, toAccountId } from "@avazal/schema/chat/ids";
import { signBody } from "@avazal/slack/auth/signature";
import { it } from "@avazal/testing/effect-test";
import { eventually } from "@avazal/testing/eventually";
import { eq } from "drizzle-orm";
import { Clock, Effect, Layer, Option, Schema } from "effect";
import { makeFetch } from "../../src/app";
import { MailWorkerLive } from "../../src/worker/worker-live";
import { UnusedPushVerifier } from "../api-client";
import { linkSlackConnect } from "../assistant/assistant-harness";
import {
  API_ORIGIN,
  openWorkspace,
  servicesHarness,
  TEST_OUTBOX_CONFIG,
  TEST_SLACK_SIGNING_SECRET,
} from "../worker/worker-harness";
import { connectSlack, SLACK } from "./chat-write-harness";

const allowed = new Set(["org-unallocated"]);
const harness = Layer.merge(MailWorkerLive, RunWatcherLive).pipe(
  Layer.provideMerge(
    servicesHarness({ enabled: false }, TEST_OUTBOX_CONFIG, allowed)
  ),
  Layer.provideMerge(UnusedPushVerifier)
);

it.live(harness, 90_000)("native Slack pilot", (it) => {
  it.effect(
    "signed Slack events forward once and block the unbound model",
    () =>
      Effect.gen(function* () {
        const slug = "native-pilot";
        const linked = yield* connectSlack(slug);
        const owner = Option.getOrThrow(
          yield* openWorkspace(`${slug}@acme.test`)
        );
        const db = yield* Database;
        const [account] = yield* Effect.promise(() =>
          db
            .select()
            .from(chatAccount)
            .where(eq(chatAccount.workspaceId, linked.workspaceId))
        );
        const destination = {
          accountId: toAccountId(account?.id),
          workspaceId: linked.workspaceId,
          memberId: SlackMemberId.make(linked.memberId),
        };
        yield* linkSlackConnect(linked.session);
        const fake = yield* SlackFake;

        const rules = yield* Triggers;
        const conversationId = linked.conversationOf(SLACK.general);
        const save = (recipe: "forward" | "summarize") =>
          rules.create(owner, {
            name: recipe,
            scope: "personal",
            when: {
              _tag: "Message",
              conditions: [
                {
                  fieldId: "where",
                  op: { _tag: "Is", values: [conversationId] },
                },
              ],
            },
            routes: [{ _tag: "Me" }],
            agent: { _tag: "Avazal", slack: { destination, recipe } },
            prompt:
              recipe === "forward" ? "" : "Only summarize checkout incidents.",
          });
        expect((yield* Effect.flip(save("forward")))._tag).toBe(
          "AgentUnavailable"
        );
        allowed.add(owner.organizationId);
        const forward = yield* save("forward");
        const filter = yield* save("summarize");
        const text = "Checkout incident: payments stalled after the release.";
        const posted = yield* fake.post({
          channel: SLACK.general,
          user: SLACK.bob,
          text,
        });
        const body = JSON.stringify(posted.envelope);
        const fetch = yield* makeFetch;
        const timestamp = String(
          Math.floor((yield* Clock.currentTimeMillis) / 1000)
        );
        const deliver = (signature: string) =>
          Effect.promise(() =>
            fetch(
              new Request(`${API_ORIGIN}/webhooks/slack/events`, {
                method: "POST",
                headers: {
                  "content-type": "application/json",
                  "x-slack-request-timestamp": timestamp,
                  "x-slack-signature": signature,
                },
                body,
              })
            )
          );
        expect((yield* deliver("wrong")).status).toBe(401);
        const signature = signBody(TEST_SLACK_SIGNING_SECRET, timestamp, body);
        expect((yield* deliver(signature)).status).toBe(200);
        expect((yield* deliver(signature)).status).toBe(200);
        const runs = (id: string) =>
          Effect.promise(() =>
            db.select().from(agentRun).where(eq(agentRun.triggerId, id))
          );
        const [blocked] = yield* eventually(
          runs(filter.id),
          (rows) => rows[0]?.state === "failed"
        );
        expect(blocked?.nativeProgress).toMatchObject({
          execution: { _tag: "ExecutionBlocked", reason: "model_unavailable" },
          attempts: 0,
        });
        const delivered = yield* eventually(
          runs(forward.id),
          (rows) => rows[0]?.state === "done"
        );
        expect(delivered).toHaveLength(1);
        expect(delivered[0]?.nativeProgress).toMatchObject({
          delivery: { _tag: "Delivered" },
          attempts: 1,
        });
        const { delivery } = yield* Schema.decodeUnknown(NativeProgress)(
          delivered[0]?.nativeProgress
        );
        if (delivery._tag !== "Delivered") {
          return yield* Effect.dieMessage("Missing Slack receipt");
        }
        const conversation = yield* fake.conversation(
          delivery.receipt.channelId
        );
        expect(conversation?.members).toEqual(
          new Set([linked.memberId, "U0AVAZALBOT"])
        );
        expect(conversation?.messages.map(({ text }) => text)).toEqual([text]);
      }).pipe(Effect.scoped)
  );
});
