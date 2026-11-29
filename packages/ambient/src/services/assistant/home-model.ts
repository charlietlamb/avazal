import { HarnessKeys } from "@avazal/agents/repositories/harness-keys";
import { ChatBotGrants } from "@avazal/chat/repositories/accounts/chat-bot-grants";
import { ChatPreferencesStore } from "@avazal/chat/repositories/chat-preferences";
import { Database } from "@avazal/db/client";
import { chatActivityDone, chatTracking } from "@avazal/db/schema";
import type {
  HomeAgent,
  HomeModel,
  InFlightAsk,
  SetupStep,
} from "@avazal/schema/assistant/home-model";
import type { TrackingView } from "@avazal/schema/assistant/tracking";
import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import type { ChatPreferences } from "@avazal/schema/chat/messages/saved";
import {
  DEFAULT_NOTICE_SETTINGS,
  NoticeSettings,
  slackDmOn,
} from "@avazal/schema/chat/notices/notice-settings";
import type { Member } from "@avazal/schema/principal";
import { refKey } from "@avazal/schema/refs/object-ref";
import { ObjectRefs } from "@avazal/schema/refs/object-refs";
import { and, eq } from "drizzle-orm";
import { Clock, DateTime, Effect, Option, Schema } from "effect";
import { messageObject } from "../../domain/links/message-object";
import { OwedStore } from "../../repositories/assistant/owed-store";
import { Owed } from "./owed";
import { askOf } from "./owed-items";
import { Tracking } from "./tracking";

export interface HomeAccount {
  readonly id: string;
  readonly workspaceId: ChatWorkspaceId;
  readonly workspaceName: string;
}

const SHOWN = 5;
const MAX_AGENTS = 99;
const IN_FLIGHT: ReadonlySet<TrackingView["stage"]> = new Set([
  "claimed",
  "shipped",
  "told",
]);

const sameNotices = Schema.equivalence(NoticeSettings);

export const makeHomeModel = Effect.gen(function* () {
  const db = yield* Database;
  const owed = yield* Owed;
  const tracking = yield* Tracking;
  const store = yield* OwedStore;
  const objects = yield* ObjectRefs;
  const preferences = yield* ChatPreferencesStore;
  const keys = yield* HarnessKeys;
  const grants = yield* ChatBotGrants;

  const exists = (query: PromiseLike<readonly unknown[]>) =>
    Effect.map(
      Effect.promise(() => query),
      (rows) => rows.length > 0
    );

  const inFlightOf = (viewer: Member) =>
    Effect.gen(function* () {
      const views = (yield* tracking.list(viewer, Option.none()))
        .filter(({ stage }) => IN_FLIGHT.has(stage))
        .slice(0, SHOWN);
      const refs = views.map(({ ref }) => ref);
      const [details, titles] = yield* Effect.all(
        [
          store.details(viewer, refs),
          objects.summaries(
            viewer,
            refs.map((ref) => messageObject(ref))
          ),
        ],
        { concurrency: "unbounded" }
      );
      return views.flatMap((view): InFlightAsk[] => {
        const detail = details.get(`${view.ref.conversationId}:${view.ref.id}`);
        const title = titles.get(refKey(messageObject(view.ref)));
        return detail === undefined || title === undefined
          ? []
          : [{ tracking: view, ask: askOf(view.ref, detail, title.title) }];
      });
    });

  const setupOf = (
    viewer: Member,
    account: HomeAccount,
    prefs: ChatPreferences
  ) =>
    Effect.gen(function* () {
      const [grant, cleared, claimed] = yield* Effect.all(
        [
          grants.forWorkspace(account.workspaceId),
          exists(
            db
              .select({ id: chatActivityDone.accountId })
              .from(chatActivityDone)
              .where(eq(chatActivityDone.accountId, account.id))
              .limit(1)
          ),
          exists(
            db
              .select({ id: chatTracking.messageId })
              .from(chatTracking)
              .where(
                and(
                  eq(chatTracking.organizationId, viewer.organizationId),
                  eq(chatTracking.ownerMemberId, viewer.memberId)
                )
              )
              .limit(1)
          ),
        ],
        { concurrency: "unbounded" }
      );
      const steps: readonly SetupStep[] = [
        { id: "slack_connected", done: true },
        { id: "app_installed", done: Option.isSome(grant) },
        { id: "first_owed_cleared", done: cleared },
        { id: "first_claim", done: claimed },
        {
          id: "notifications_reviewed",
          done: !sameNotices(prefs.notices, DEFAULT_NOTICE_SETTINGS),
        },
      ];
      return steps;
    });

  const agentsOf = (viewer: Member) =>
    Effect.map(keys.list(viewer), (views) =>
      views
        .filter(({ status }) => status === "ok")
        .slice(0, MAX_AGENTS)
        .map(
          (view): HomeAgent => ({
            name: view.label,
            pick: { credentialId: view.id, targetId: null },
          })
        )
    );

  return (viewer: Member, account: HomeAccount) =>
    Effect.gen(function* () {
      const prefs = yield* preferences.get(viewer);
      const [counts, page, inFlight, setup, agents, now] = yield* Effect.all(
        [
          owed.counts(viewer),
          owed.page(viewer, {}),
          inFlightOf(viewer),
          setupOf(viewer, account, prefs),
          agentsOf(viewer),
          Clock.currentTimeMillis,
        ],
        { concurrency: "unbounded" }
      );
      const model: HomeModel = {
        workspaceName: account.workspaceName,
        updatedAt: DateTime.unsafeMake(now),
        counts,
        yours: page.items
          .filter(({ group }) => group === "yours")
          .slice(0, SHOWN),
        customers: page.items
          .filter(({ group }) => group === "customers")
          .slice(0, SHOWN),
        inFlight,
        setup,
        settings: {
          reactionTriggers: prefs.reactionTriggers,
          urgentDm: slackDmOn(prefs.notices, "urgent"),
          agentDm: slackDmOn(prefs.notices, "agent"),
          defaultAgent: prefs.defaultAgent,
          agents,
        },
      };
      return model;
    }).pipe(Effect.withSpan("AssistantHome.model"));
});
