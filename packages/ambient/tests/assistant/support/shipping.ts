import { Rejected } from "@avazal/chat/domain/errors";
import { SlackSurfaces } from "@avazal/chat/ports/slack-surfaces";
import {
  ChatDrafts,
  ChatDraftsLive,
} from "@avazal/chat/repositories/messages/chat-drafts";
import { ChatWrites } from "@avazal/chat-sync/services/writes/chat-writes";
import { Database } from "@avazal/db/client";
import { chatTracking } from "@avazal/db/schema";
import type { MessageRef } from "@avazal/schema/ambient/classification";
import type { Shipment } from "@avazal/schema/assistant/shipment";
import type {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import {
  plainText,
  type RichText,
} from "@avazal/schema/chat/messages/rich-text";
import { type Member, MemberId } from "@avazal/schema/principal";
import type { BotMessage, DmRef } from "@avazal/schema/slack/messages";
import { and, eq } from "drizzle-orm";
import { Effect, Layer, Option } from "effect";
import { Shipments } from "../../../src/ports/shipments";
import { DraftFailed, TrackingReply } from "../../../src/ports/tracking-reply";
import { ReceiptStore } from "../../../src/repositories/receipt-store";
import { DraftNoticeBlocksLive } from "../../../src/services/assistant/draft-notice-blocks";
import { DraftSendLive } from "../../../src/services/assistant/draft-send";
import { ShipmentsLive } from "../../../src/services/assistant/shipments";
import {
  Tracking,
  TrackingNoop,
} from "../../../src/services/assistant/tracking";
import { NoticeViewsLive } from "../../../src/services/notices/notice-views";
import {
  EffectsTestLive,
  resetFakes,
  team,
  x,
} from "../../support/effects-harness";

export const REPLY = "Fixed, rolling out now.";

export interface Sent {
  readonly content: string;
  readonly conversationId: ConversationId;
  readonly threadRootId: ExternalId | undefined;
  readonly userId: string;
}

export const fakes = {
  drafted: 0,
  failDraft: false,
  shipped: 0,
  told: [] as string[],
  sent: [] as Sent[],
  rejectSend: null as string | null,
  dms: [] as { readonly ref: DmRef; readonly message: BotMessage }[],
};

const resetShipping = Effect.sync(() => {
  fakes.drafted = 0;
  fakes.failDraft = false;
  fakes.shipped = 0;
  fakes.told.length = 0;
  fakes.sent.length = 0;
  fakes.rejectSend = null;
  fakes.dms.length = 0;
});

const scriptedReplies = Layer.succeed(TrackingReply, {
  draft: () =>
    Effect.suspend(() => {
      fakes.drafted += 1;
      if (fakes.failDraft) {
        fakes.failDraft = false;
        return Effect.fail(new DraftFailed({ message: "reply broke length" }));
      }
      return Effect.succeed({ text: REPLY });
    }),
});

const ownerOf = (ref: MessageRef) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .select({ owner: chatTracking.ownerMemberId })
        .from(chatTracking)
        .where(
          and(
            eq(chatTracking.conversationId, ref.conversationId),
            eq(chatTracking.messageId, ref.id)
          )
        )
    )
  ).pipe(
    Effect.map(([row]) => ({
      ref,
      working: false,
      ...(row?.owner ? { owner: MemberId.make(row.owner) } : {}),
    }))
  );

const trackedOwners = Layer.effect(
  Tracking,
  Effect.gen(function* () {
    const db = yield* Database;
    const noop = yield* Effect.provide(Tracking, TrackingNoop);
    const view = (ref: MessageRef) =>
      Effect.provideService(ownerOf(ref), Database, db);
    return Tracking.of({
      ...noop,
      shipped: (ref) =>
        Effect.zipRight(
          Effect.sync(() => {
            fakes.shipped += 1;
          }),
          Effect.map(view(ref), (found) => ({
            ...found,
            stage: "shipped" as const,
          }))
        ),
      told: (ref, draftId) =>
        Effect.zipRight(
          Effect.sync(() => {
            fakes.told.push(draftId);
          }),
          Effect.map(view(ref), (found) => ({
            ...found,
            stage: "told" as const,
          }))
        ),
    });
  })
);

const scriptedWrites = Layer.mock(ChatWrites, {
  send: (session, conversationId, request) =>
    Effect.suspend(() => {
      if (fakes.rejectSend !== null) {
        return Effect.fail(new Rejected({ reason: fakes.rejectSend }));
      }
      fakes.sent.push({
        content: plainText(request.content),
        conversationId,
        threadRootId: request.threadRootId,
        userId: session.userId,
      });
      return Effect.succeed({
        conversationId,
        id: x(`9.00010${fakes.sent.length}`),
        sentAt: new Date(0),
        author: { _tag: "Member" as const, memberId: x("U0MAYA") },
        kind: "message" as const,
        system: null,
        content: request.content,
        attachments: [],
        thread: null,
        editedAt: null,
        restricted: null,
        files: [],
        reactions: [],
        pinned: false,
        deletedAt: null,
      });
    }),
});

const recordedDms = Layer.mock(SlackSurfaces, {
  updateBlocks: (ref, message) =>
    Effect.sync(() => {
      fakes.dms.push({ ref, message });
    }),
});

export const ShippingTestLive = Layer.mergeAll(
  ShipmentsLive,
  DraftNoticeBlocksLive,
  NoticeViewsLive,
  DraftSendLive.pipe(Layer.provide(Layer.merge(scriptedWrites, recordedDms)))
).pipe(
  Layer.provideMerge(Layer.mergeAll(scriptedReplies, trackedOwners)),
  Layer.provideMerge(ChatDraftsLive),
  Layer.provideMerge(EffectsTestLive)
);

export const PR: Shipment = {
  _tag: "PullMerged",
  repo: "acme/app",
  number: 12,
  url: "https://github.com/acme/app/pull/12",
  mergedAt: new Date(Date.UTC(2026, 10, 29, 3)),
};

export const ISSUE: Shipment = {
  _tag: "IssueClosed",
  issueId: "lin_export",
  title: "Export hangs",
};

export const PR_KEY = "pr:acme/app#12";

const draftsIn = (member: Member, workspaceId: ChatWorkspaceId) =>
  Effect.flatMap(ChatDrafts, (drafts) =>
    Effect.map(drafts.list(member, workspaceId), (page) =>
      Option.match(page, {
        onNone: () => [],
        onSome: ({ drafts: listed }) =>
          listed.map((draft) => ({
            source: draft.source,
            text: plainText(draft.content),
            threadRootId: draft.threadRootId,
          })),
      })
    )
  );

export const shippingWorld = (
  slug: string,
  owner: "maya" | null,
  state = "claimed"
) =>
  Effect.gen(function* () {
    yield* resetFakes;
    yield* resetShipping;
    const db = yield* Database;
    const t = yield* team(slug);
    const now = new Date();
    yield* Effect.promise(() =>
      db.insert(chatTracking).values({
        organizationId: t.owner.organizationId,
        conversationId: t.message.conversationId,
        messageId: t.message.messageId,
        workspaceId: t.workspaceId,
        state,
        ownerMemberId: owner === null ? null : t.maya.memberId,
        source: "avazal",
        repo: "acme/app",
        pullRequestNumber: 12,
        linearIssueId: "lin_export",
        openedAt: now,
        updatedAt: now,
      })
    );
    const shipments = yield* Shipments;
    const receipts = yield* ReceiptStore;
    const trackingKey = `${t.message.conversationId}:${t.message.messageId}`;
    const ship = (shipment: Shipment) =>
      shipments.shipped(t.owner.organizationId, shipment);
    const receipt = (shipmentKey: string) =>
      receipts.atStep(
        t.owner.organizationId,
        `draft:${trackingKey}:${shipmentKey}`
      );
    const notice = (shipmentKey: string) =>
      Effect.map(
        receipt(shipmentKey),
        Option.map((found) => found.effect)
      );
    const draftId = (shipmentKey: string) =>
      Effect.map(notice(shipmentKey), (effect) => {
        const found = Option.getOrThrow(effect);
        return found._tag === "Notify" ? (found.draftId ?? "") : "";
      });
    const delivered = (shipmentKey: string) =>
      Effect.flatMap(receipt(shipmentKey), (found) =>
        receipts.fillDm(Option.getOrThrow(found), {
          channel: "D0MAYA",
          ts: "5.000100",
        })
      );
    const threadDrafts = (member: Member) => draftsIn(member, t.workspaceId);
    return {
      ...t,
      ship,
      receipt,
      notice,
      draftId,
      delivered,
      threadDrafts,
    };
  });

export const typed = (
  member: Member,
  conversationId: ConversationId,
  threadRootId: ExternalId,
  content: RichText
) =>
  Effect.flatMap(ChatDrafts, (drafts) =>
    drafts.save(member, { conversationId, threadRootId, content, files: [] })
  );
