import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { chatConversation, chatMessage } from "@avazal/db/schema";
import { SlackFake } from "@avazal/fakes/slack/slack-fake";
import { DEFAULT_WORKSPACE } from "@avazal/fakes/slack/workspace/default-workspace";
import type { MessagePage } from "@avazal/schema/chat/api/read";
import { toConversationId, toWorkspaceId } from "@avazal/schema/chat/ids";
import { SLACK_PROVIDER_ID } from "@avazal/slack/transport/wire";
import { it } from "@avazal/testing/effect-test";
import { and, eq } from "drizzle-orm";
import { Clock, Effect } from "effect";
import {
  HistoryNudge,
  HistoryNudgeLive,
} from "../../src/services/backfill/history-nudge";
import { ChatIngest } from "../../src/services/ingest/ingest";
import { connect, drainJobs, harness, signed } from "../harness";

const { alice, bob, general } = DEFAULT_WORKSPACE;

const generalOf = (organizationId: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const [row] = yield* Effect.promise(() =>
      db
        .select({
          id: chatConversation.id,
          workspaceId: chatConversation.workspaceId,
        })
        .from(chatConversation)
        .where(
          and(
            eq(chatConversation.organizationId, organizationId),
            eq(chatConversation.externalId, general)
          )
        )
    );
    return {
      id: toConversationId(row?.id ?? ""),
      workspaceId: toWorkspaceId(row?.workspaceId ?? ""),
    };
  });

const stored = (organizationId: string, ts: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const rows = yield* Effect.promise(() =>
      db
        .select({ id: chatMessage.externalId })
        .from(chatMessage)
        .where(
          and(
            eq(chatMessage.organizationId, organizationId),
            eq(chatMessage.externalId, ts)
          )
        )
    );
    return rows.length > 0;
  });

const dropped = (text: string) =>
  Effect.gen(function* () {
    const fake = yield* SlackFake;
    yield* fake.setAutoEvents(false);
    return yield* fake.post({ channel: general, user: bob, text });
  });

it.live(harness(true), 60_000)("event gaps", (it) => {
  it.effect(
    "a live event backfills a message whose own event was dropped",
    () =>
      Effect.gen(function* () {
        const { organizationId } = yield* connect("gaps_live", alice);
        yield* drainJobs();
        const lost = yield* dropped("this event never arrives");
        const later = yield* dropped("this one does");
        const now = yield* Clock.currentTimeMillis;
        yield* (yield* ChatIngest).receive(
          SLACK_PROVIDER_ID,
          signed(later.envelope, now),
          { trusted: false }
        );
        yield* drainJobs();
        expect(yield* stored(organizationId, later.ts)).toBe(true);
        expect(yield* stored(organizationId, lost.ts)).toBe(true);
      })
  );

  it.effect(
    "opening a conversation backfills a message whose event was dropped",
    () =>
      Effect.gen(function* () {
        const { organizationId } = yield* connect("gaps_open", alice);
        yield* drainJobs();
        const lost = yield* dropped("posted while the socket dropped it");
        const conversation = yield* generalOf(organizationId);
        const page = {
          conversation,
          backfilling: false,
        } as unknown as MessagePage;
        yield* Effect.flatMap(HistoryNudge, (nudge) =>
          nudge.afterRead(page)
        ).pipe(Effect.provide(HistoryNudgeLive));
        yield* drainJobs();
        expect(yield* stored(organizationId, lost.ts)).toBe(true);
      })
  );
});
