import {
  SlackSurfaces,
  type SurfaceError,
} from "@avazal/chat/ports/slack-surfaces";
import { ChatBotGrants } from "@avazal/chat/repositories/accounts/chat-bot-grants";
import { Database } from "@avazal/db/client";
import { chatAccount, chatWorkspace } from "@avazal/db/schema";
import { stepKeys } from "@avazal/schema/ambient/step-keys";
import {
  type ChatWorkspaceId,
  toExternalId,
  toWorkspaceId,
} from "@avazal/schema/chat/ids";
import { type Member, MemberId, type UserId } from "@avazal/schema/principal";
import type { HomeView } from "@avazal/schema/slack/views";
import { renderHome, renderSignedOut } from "@avazal/slack/render/home";
import { and, eq, isNotNull, isNull } from "drizzle-orm";
import {
  Array as Arr,
  Clock,
  Context,
  Duration,
  Effect,
  Layer,
  Option,
  Schedule,
} from "effect";
import type { RefreshHome } from "../../domain/jobs";
import {
  ArrivalRecipients,
  ArrivalRecipientsLive,
} from "../../repositories/assistant/arrival-recipients";
import { OwedStoreLive } from "../../repositories/assistant/owed-store";
import {
  WorkspaceNames,
  WorkspaceNamesLive,
} from "../../repositories/assistant/workspace-names";
import { AppOrigin } from "../notices/deliver-notice";
import { AmbientNotices } from "../notices/notices";
import { type HomeAccount, makeHomeModel } from "./home-model";

export class AssistantHome extends Context.Tag("@avazal/ambient/AssistantHome")<
  AssistantHome,
  { readonly refresh: (job: RefreshHome) => Effect.Effect<void> }
>() {}

interface OpenedAccount extends HomeAccount {
  readonly memberExternalId: string;
  readonly organizationId: string;
}

const PUBLISH_RETRIES = 3;

const rateLimited = Schedule.identity<SurfaceError>().pipe(
  Schedule.addDelay((error) =>
    error._tag === "RateLimited" ? error.retryAfter : Duration.seconds(1)
  ),
  Schedule.intersect(Schedule.recurs(PUBLISH_RETRIES))
);

export const AssistantHomeLive = Layer.effect(
  AssistantHome,
  Effect.gen(function* () {
    const db = yield* Database;
    const workspaces = yield* WorkspaceNames;
    const modelOf = yield* makeHomeModel;
    const recipients = yield* ArrivalRecipients;
    const grants = yield* ChatBotGrants;
    const notices = yield* AmbientNotices;
    const slack = yield* SlackSurfaces;
    const web = yield* AppOrigin;
    const links = { web };

    const accountFields = {
      id: chatAccount.id,
      organizationId: chatAccount.organizationId,
      workspaceId: chatAccount.workspaceId,
      memberExternalId: chatAccount.memberExternalId,
    };

    const openedFirst = (userId: UserId, workspaceId: ChatWorkspaceId) =>
      Effect.flatMap(Clock.currentTimeMillis, (now) =>
        Effect.promise(() =>
          db
            .update(chatAccount)
            .set({ homeOpenedAt: new Date(now) })
            .where(
              and(
                eq(chatAccount.userId, userId),
                eq(chatAccount.workspaceId, workspaceId),
                eq(chatAccount.status, "active"),
                isNull(chatAccount.homeOpenedAt)
              )
            )
            .returning({ id: chatAccount.id })
        )
      );

    const homes = (userId: UserId) =>
      Effect.promise(() =>
        db
          .select(accountFields)
          .from(chatAccount)
          .innerJoin(
            chatWorkspace,
            eq(chatWorkspace.id, chatAccount.workspaceId)
          )
          .where(
            and(
              eq(chatAccount.userId, userId),
              eq(chatAccount.status, "active"),
              eq(chatWorkspace.provider, "slack"),
              isNotNull(chatAccount.homeOpenedAt)
            )
          )
      ).pipe(
        Effect.flatMap((rows) =>
          Effect.map(
            workspaces.of(rows.map(({ workspaceId }) => workspaceId)),
            (names) =>
              rows.map(
                (row): OpenedAccount => ({
                  ...row,
                  workspaceId: toWorkspaceId(row.workspaceId),
                  workspaceName: names.get(row.workspaceId) ?? "Slack",
                })
              )
          )
        )
      );

    const memberOf = (userId: UserId, account: OpenedAccount) =>
      Effect.map(
        recipients.members(account.organizationId, [userId]),
        (found) => Option.map(Arr.head(found), ({ member }) => member)
      );

    const welcome = (member: Member, account: OpenedAccount) =>
      Effect.gen(function* () {
        const grant = yield* grants.forWorkspace(account.workspaceId);
        if (Option.isNone(grant) || grant.value.userId !== member.userId) {
          return;
        }
        const subject = {
          _tag: "ChatMember" as const,
          member: account.memberExternalId,
        };
        yield* notices.send(
          { organizationId: member.organizationId, userId: member.userId },
          { stepKey: stepKeys.welcome(member.userId) },
          Effect.succeed({
            effect: {
              _tag: "Notify" as const,
              subject,
              who: MemberId.make(member.memberId),
              template: "welcome" as const,
            },
            recipientId: member.userId,
            target: subject,
          })
        );
      }).pipe(
        Effect.catchTags({
          BudgetExceeded: (error) =>
            Effect.logError("welcome over the notice budget", error),
          JobQueueError: (error) =>
            Effect.logError("welcome stored but not queued", error),
        }),
        Effect.withSpan("AssistantHome.welcome")
      );

    const publish = (account: OpenedAccount, view: HomeView) =>
      slack
        .publishHome(
          {
            workspaceId: account.workspaceId,
            userExternalId: toExternalId(account.memberExternalId),
          },
          view
        )
        .pipe(
          Effect.retry({
            schedule: rateLimited,
            while: (error) => error._tag === "RateLimited",
          }),
          Effect.catchAll((error) =>
            Effect.logWarning("home not published").pipe(
              Effect.annotateLogs({ error: error._tag })
            )
          )
        );

    const refreshOne = (
      userId: UserId,
      account: OpenedAccount,
      first: boolean
    ) =>
      Effect.gen(function* () {
        const member = yield* memberOf(userId, account);
        if (Option.isNone(member)) {
          return yield* publish(account, renderSignedOut(links));
        }
        if (first) {
          yield* welcome(member.value, account);
        }
        const model = yield* modelOf(member.value, account);
        yield* publish(account, renderHome(model, links));
      }).pipe(Effect.annotateLogs({ workspaceId: account.workspaceId }));

    const refresh = (job: RefreshHome) =>
      Effect.gen(function* () {
        const first =
          job.opened === undefined
            ? []
            : yield* openedFirst(job.userId, job.opened);
        const firstIds = new Set(first.map(({ id }) => id));
        const accounts = yield* homes(job.userId);
        yield* Effect.forEach(
          accounts,
          (account) =>
            refreshOne(job.userId, account, firstIds.has(account.id)),
          { discard: true }
        );
      }).pipe(
        Effect.annotateLogs({ userId: job.userId }),
        Effect.withSpan("AssistantHome.refresh")
      );

    return AssistantHome.of({ refresh });
  })
).pipe(
  Layer.provide(
    Layer.mergeAll(ArrivalRecipientsLive, OwedStoreLive, WorkspaceNamesLive)
  )
);
