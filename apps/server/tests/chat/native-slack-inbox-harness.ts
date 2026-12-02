import { Database } from "@avazal/db/client";
import { chatAccount } from "@avazal/db/schema";
import type { TriggerDraft } from "@avazal/schema/ambient/triggers/trigger";
import { SlackMemberId, toAccountId } from "@avazal/schema/chat/ids";
import { signBody } from "@avazal/slack/auth/signature";
import { eq } from "drizzle-orm";
import { Clock, Effect, Layer } from "effect";
import { makeFetch } from "../../src/app";
import { NativeSlackInboxStoreLive } from "../../src/repositories/native-slack-inbox-store";
import { UnusedPushVerifier } from "../api-client";
import {
  API_ORIGIN,
  servicesHarness,
  TEST_OUTBOX_CONFIG,
  TEST_SLACK_SIGNING_SECRET,
} from "../worker/worker-harness";
import { type connectSlack, SLACK } from "./chat-write-harness";

export const makeInboxHarness = () => {
  const allowed = new Set(["org-unallocated"]);
  const harness = NativeSlackInboxStoreLive.pipe(
    Layer.provideMerge(
      servicesHarness({ enabled: false }, TEST_OUTBOX_CONFIG, allowed)
    ),
    Layer.provideMerge(UnusedPushVerifier)
  );
  return { allowed, harness };
};

export const signedDelivery = Effect.fn("signedDelivery")(function* (
  rawBody: string
) {
  const fetch = yield* makeFetch;
  const request = yield* signedSlackRequest(rawBody);
  return Effect.promise(() =>
    fetch(
      new Request(`${API_ORIGIN}/webhooks/slack/events`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...request.headers,
        },
        body: rawBody,
      })
    )
  );
});

export const signedSlackRequest = Effect.fn("signedSlackRequest")(function* (
  rawBody: string
) {
  const timestamp = String(Math.floor((yield* Clock.currentTimeMillis) / 1000));
  return {
    rawBody,
    headers: {
      "x-slack-request-timestamp": timestamp,
      "x-slack-signature": signBody(
        TEST_SLACK_SIGNING_SECRET,
        timestamp,
        rawBody
      ),
    },
  };
});

type Linked = Effect.Effect.Success<ReturnType<typeof connectSlack>>;

export const pinnedSlackDraft = Effect.fn("pinnedSlackDraft")(function* (
  linked: Linked
) {
  const db = yield* Database;
  const [account] = yield* Effect.promise(() =>
    db
      .select()
      .from(chatAccount)
      .where(eq(chatAccount.workspaceId, linked.workspaceId))
  );
  const conversationId = linked.conversationOf(SLACK.general);
  return {
    name: "Pinned Slack",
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
    agent: {
      _tag: "Avazal",
      slack: {
        destination: {
          accountId: toAccountId(account?.id),
          workspaceId: linked.workspaceId,
          memberId: SlackMemberId.make(linked.memberId),
        },
        recipe: "forward",
      },
    },
    prompt: "",
  } satisfies TriggerDraft;
});
