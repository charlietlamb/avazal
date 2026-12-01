import { SlackSurfaces } from "@avazal/chat/ports/slack-surfaces";
import { ChatPreferencesStore } from "@avazal/chat/repositories/chat-preferences";
import { ownedBy, viewerOf } from "@avazal/chat/repositories/db/viewer";
import { Database } from "@avazal/db/client";
import { chatAccount, chatWorkspace } from "@avazal/db/schema";
import type { NoticeTemplate } from "@avazal/schema/ambient/effects";
import {
  ConversationId,
  toExternalId,
  toWorkspaceId,
} from "@avazal/schema/chat/ids";
import { slackDmOn } from "@avazal/schema/chat/notices/notice-settings";
import type { Session } from "@avazal/schema/principal";
import type { BotMessage, BotTarget } from "@avazal/schema/slack/messages";
import { and, asc, eq } from "drizzle-orm";
import {
  Array as Arr,
  Config,
  Context,
  Effect,
  Either,
  Layer,
  Option,
  Schedule,
  Schema,
} from "effect";
import type { DeliverNotice } from "../../domain/jobs";
import { messageOf } from "../../domain/links/message-object";
import {
  ReceiptStore,
  type StoredReceipt,
} from "../../repositories/receipt-store";
import { NoticeBlocks } from "./notice-blocks";
import { NOTICE_KIND, type NoticeView, NoticeViews } from "./notice-views";

export type DmBlock = "dm_off" | "no_slack";

export class NoticeDelivery extends Context.Tag(
  "@avazal/ambient/NoticeDelivery"
)<
  NoticeDelivery,
  {
    readonly deliver: (job: DeliverNotice) => Effect.Effect<void>;
    readonly blocked: (
      session: Session,
      template: NoticeTemplate
    ) => Effect.Effect<Option.Option<DmBlock>>;
  }
>() {}

export const AppOrigin = Config.string("AVAZAL_APP_ORIGIN").pipe(
  Config.withDefault("https://www.avazal.com")
);

const SECTION_LIMIT = 3000;

const rateLimitedRetry = Schedule.exponential("500 millis").pipe(
  Schedule.jittered,
  Schedule.intersect(Schedule.recurs(3))
);

const decodeConversationId = Schema.decodeUnknownOption(ConversationId);

export const noticeMessage = (
  view: Pick<NoticeView, "title" | "body" | "path">,
  origin: string
): BotMessage => ({
  text: view.title,
  blocks: [
    {
      type: "section",
      text: {
        type: "mrkdwn",
        text: `*${view.title}*\n${view.body}`.slice(0, SECTION_LIMIT),
      },
    },
    {
      type: "actions",
      elements: [
        {
          type: "button",
          action_id: "link:open-notice",
          text: { type: "plain_text", text: "Open in Avazal" },
          url: new URL(view.path, origin).toString(),
        },
      ],
    },
  ],
});

const pendingOf = (receipt: StoredReceipt): Either.Either<Session, string> => {
  if (receipt.effect._tag !== "Notify" || receipt.recipientId === null) {
    return Either.left("not a notice");
  }
  if (receipt.undoneAt !== undefined) {
    return Either.left("undone");
  }
  return receipt.effect.dmTs === undefined
    ? Either.right({
        organizationId: receipt.organizationId,
        userId: receipt.recipientId,
      })
    : Either.left("already sent");
};

const skip = (reason: string) =>
  Effect.logInfo("notice not sent as a DM").pipe(
    Effect.annotateLogs({ reason })
  );

export const NoticeDeliveryLive = Layer.effect(
  NoticeDelivery,
  Effect.gen(function* () {
    const db = yield* Database;
    const receipts = yield* ReceiptStore;
    const views = yield* NoticeViews;
    const preferences = yield* ChatPreferencesStore;
    const surfaces = yield* Effect.serviceOption(SlackSurfaces);
    const origin = yield* AppOrigin;
    const custom = yield* Effect.serviceOption(NoticeBlocks);

    const messageFor = (receipt: StoredReceipt, view: NoticeView) =>
      Option.match(custom, {
        onNone: () => Effect.succeed(noticeMessage(view, origin)),
        onSome: ({ blocks }) =>
          Effect.map(
            blocks(receipt, view),
            Option.getOrElse(() => noticeMessage(view, origin))
          ),
      });

    const wantsDm = (session: Session, template: NoticeTemplate) =>
      template === "welcome"
        ? Effect.succeed(true)
        : Effect.map(preferences.get(session), ({ notices }) =>
            slackDmOn(notices, NOTICE_KIND[template])
          );

    const slackAccount = (session: Session, member: string | null) =>
      Effect.map(
        Effect.promise(() =>
          db
            .select({
              workspaceId: chatAccount.workspaceId,
              memberId: chatAccount.memberExternalId,
            })
            .from(chatAccount)
            .innerJoin(
              chatWorkspace,
              eq(chatWorkspace.id, chatAccount.workspaceId)
            )
            .where(
              and(
                ownedBy(session),
                eq(chatWorkspace.provider, "slack"),
                member === null
                  ? undefined
                  : eq(chatAccount.memberExternalId, member)
              )
            )
            .orderBy(asc(chatAccount.createdAt))
            .limit(1)
        ),
        (rows) =>
          Option.map(
            Arr.head(rows),
            (row): BotTarget => ({
              workspaceId: toWorkspaceId(row.workspaceId),
              userExternalId: toExternalId(row.memberId),
            })
          )
      );

    const targetOf = (session: Session, receipt: StoredReceipt) => {
      if (receipt.effect._tag !== "Notify") {
        return Effect.succeedNone;
      }
      const { subject } = receipt.effect;
      const message = messageOf(subject);
      if (message !== null) {
        return Option.match(decodeConversationId(message.conversationId), {
          onNone: () => Effect.succeedNone,
          onSome: (conversationId) =>
            Effect.map(
              Effect.promise(() => viewerOf(db, session, conversationId)),
              (viewer) =>
                viewer === undefined || viewer.workspace.provider !== "slack"
                  ? Option.none()
                  : Option.some<BotTarget>({
                      workspaceId: toWorkspaceId(viewer.workspace.id),
                      userExternalId: viewer.memberId,
                    })
            ),
        });
      }
      return slackAccount(
        session,
        subject._tag === "ChatMember" ? subject.member : null
      );
    };

    const post = (
      slack: SlackSurfaces["Type"],
      receipt: StoredReceipt,
      view: NoticeView,
      to: BotTarget
    ) =>
      messageFor(receipt, view).pipe(
        Effect.flatMap((message) => slack.postBlocks(to, message)),
        Effect.retry({
          schedule: rateLimitedRetry,
          while: (error) => error._tag === "RateLimited",
        }),
        Effect.flatMap((dm) => receipts.fillDm(receipt, dm)),
        Effect.flatMap((filled) =>
          filled ? Effect.void : skip("dm already recorded")
        ),
        Effect.catchAll((error) =>
          Effect.logWarning("notice DM failed").pipe(
            Effect.annotateLogs({ error: error._tag })
          )
        )
      );

    const send = (receipt: StoredReceipt) =>
      Effect.gen(function* () {
        const pending = pendingOf(receipt);
        if (Either.isLeft(pending)) {
          return yield* skip(pending.left);
        }
        const session = pending.right;
        const view = Arr.head(yield* views.views(session, [receipt]));
        if (Option.isNone(view)) {
          return yield* skip("nothing to show");
        }
        if (!(yield* wantsDm(session, view.value.template))) {
          return yield* skip("slack dm off");
        }
        if (Option.isNone(surfaces)) {
          return yield* skip("no slack surfaces");
        }
        const target = yield* targetOf(session, receipt);
        if (Option.isNone(target)) {
          return yield* skip("no slack account");
        }
        yield* post(surfaces.value, receipt, view.value, target.value);
      });

    const deliver = (job: DeliverNotice) =>
      receipts.byId(job.receiptId).pipe(
        Effect.flatMap(
          Option.match({
            onNone: () => skip("no receipt"),
            onSome: send,
          })
        ),
        Effect.annotateLogs({ receiptId: job.receiptId }),
        Effect.withSpan("NoticeDelivery.deliver")
      );

    const blocked = (session: Session, template: NoticeTemplate) =>
      Effect.gen(function* () {
        if (!(yield* wantsDm(session, template))) {
          return Option.some<DmBlock>("dm_off");
        }
        const account = Option.isNone(surfaces)
          ? Option.none()
          : yield* slackAccount(session, null);
        return Option.isNone(account)
          ? Option.some<DmBlock>("no_slack")
          : Option.none();
      }).pipe(Effect.withSpan("NoticeDelivery.blocked"));

    return NoticeDelivery.of({ deliver, blocked });
  })
);
