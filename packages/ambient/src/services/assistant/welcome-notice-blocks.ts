import { Database } from "@avazal/db/client";
import { chatAccount, chatWorkspace, user } from "@avazal/db/schema";
import type { BotMessage } from "@avazal/schema/slack/messages";
import { renderWelcome, slackHomeUrl } from "@avazal/slack/render/welcome";
import { and, eq } from "drizzle-orm";
import { Array as Arr, Effect, Layer, Option } from "effect";
import {
  WorkspaceNames,
  WorkspaceNamesLive,
} from "../../repositories/assistant/workspace-names";
import type { StoredReceipt } from "../../repositories/receipt-store";
import { AppOrigin } from "../notices/deliver-notice";
import { NoticeBlocks } from "../notices/notice-blocks";

const WHITESPACE = /\s+/;

const firstNameOf = (name: string) => name.trim().split(WHITESPACE)[0];

export const WelcomeNoticeBlocksLive = Layer.effect(
  NoticeBlocks,
  Effect.gen(function* () {
    const db = yield* Database;
    const workspaces = yield* WorkspaceNames;
    const web = yield* AppOrigin;

    const placeOf = (receipt: StoredReceipt, member: string) =>
      Effect.promise(() =>
        db
          .select({
            name: user.name,
            workspaceId: chatWorkspace.id,
            teamId: chatWorkspace.externalId,
            appId: chatWorkspace.ownAppId,
          })
          .from(chatAccount)
          .innerJoin(
            chatWorkspace,
            eq(chatWorkspace.id, chatAccount.workspaceId)
          )
          .innerJoin(user, eq(user.id, chatAccount.userId))
          .where(
            and(
              eq(chatAccount.organizationId, receipt.organizationId),
              eq(chatAccount.userId, receipt.recipientId ?? ""),
              eq(chatAccount.memberExternalId, member)
            )
          )
          .limit(1)
      ).pipe(Effect.map(Arr.head));

    const blocks = (receipt: StoredReceipt) =>
      Effect.gen(function* () {
        const { effect } = receipt;
        if (
          effect._tag !== "Notify" ||
          effect.template !== "welcome" ||
          effect.subject._tag !== "ChatMember"
        ) {
          return Option.none<BotMessage>();
        }
        const place = yield* placeOf(receipt, effect.subject.member);
        if (Option.isNone(place)) {
          return Option.none<BotMessage>();
        }
        const found = place.value;
        const names = yield* workspaces.of([found.workspaceId]);
        return Option.some(
          renderWelcome(
            {
              firstName: firstNameOf(found.name),
              workspaceName: names.get(found.workspaceId) ?? "Slack",
              homeUrl:
                found.appId === null
                  ? undefined
                  : slackHomeUrl(found.teamId, found.appId),
            },
            { web }
          )
        );
      }).pipe(Effect.withSpan("WelcomeNoticeBlocks.blocks"));

    return NoticeBlocks.of({ blocks });
  })
).pipe(Layer.provide(WorkspaceNamesLive));
