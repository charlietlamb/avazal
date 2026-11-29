import {
  TrackingMessages,
  TrackingMessagesLive,
} from "@avazal/ai/repositories/tracking/tracking-messages";
import {
  type ShippedWork,
  TrackingFacts,
} from "@avazal/ai/services/tracking/reply-facts";
import { DraftFailed } from "@avazal/ambient/ports/tracking-reply";
import { Database } from "@avazal/db/client";
import { chatTracking, member, user } from "@avazal/db/schema";
import { LinearProvider } from "@avazal/linear/linear-provider";
import { LinearConnections } from "@avazal/linear/repositories/linear-connections";
import type { TrackingView } from "@avazal/schema/assistant/tracking";
import { LinearIssueKey } from "@avazal/schema/linear/linear";
import { and, eq } from "drizzle-orm";
import { Array as Arr, Effect, Layer, Option, Schema } from "effect";
import { githubApiOrigin, githubAppConfig } from "../routes/github-app";
import { githubDevelopmentIdentity } from "../routes/github-development-identity";
import { readGithubPullText } from "../routes/github-development-provider";
import { workDevelopmentStore } from "../routes/work-development-store";

const NO_WORK = "no shipped work to describe";

const draftFailed = (message: string) => () => new DraftFailed({ message });

export const TrackingFactsLive = Layer.effect(
  TrackingFacts,
  Effect.gen(function* () {
    const db = yield* Database;
    const connections = yield* LinearConnections;
    const linear = yield* LinearProvider;
    const app = yield* githubAppConfig;
    const origin = yield* githubApiOrigin;
    const developments = workDevelopmentStore(db);
    const messages = yield* TrackingMessages;

    const ownerOf = (tracking: TrackingView) =>
      Effect.promise(() =>
        db
          .select({ organizationId: member.organizationId, name: user.name })
          .from(member)
          .innerJoin(user, eq(user.id, member.userId))
          .where(eq(member.id, tracking.owner ?? ""))
          .limit(1)
      ).pipe(
        Effect.flatMap(Arr.head),
        Effect.orElseFail(draftFailed("tracking has no owner"))
      );

    const pullOf = (
      organizationId: string,
      pullRequest: NonNullable<TrackingView["pullRequest"]>
    ) =>
      Effect.gen(function* () {
        const identity = githubDevelopmentIdentity(pullRequest.url);
        if (identity?.kind !== "pull" || Option.isNone(app)) {
          return yield* new DraftFailed({ message: NO_WORK });
        }
        const grants = yield* developments.listGrants(organizationId);
        const pull = yield* readGithubPullText(
          app.value,
          origin,
          grants,
          identity
        ).pipe(Effect.orElseFail(draftFailed("pull request is unreadable")));
        if (pull.title === undefined) {
          return yield* new DraftFailed({ message: NO_WORK });
        }
        return {
          _tag: "Pull",
          title: pull.title,
          ...(pull.body === undefined ? {} : { body: pull.body }),
        } satisfies ShippedWork;
      });

    const issueOf = (organizationId: string, ref: TrackingView["ref"]) =>
      Effect.gen(function* () {
        const [row] = yield* Effect.promise(() =>
          db
            .select({ linearIssueId: chatTracking.linearIssueId })
            .from(chatTracking)
            .where(
              and(
                eq(chatTracking.organizationId, organizationId),
                eq(chatTracking.conversationId, ref.conversationId),
                eq(chatTracking.messageId, ref.id)
              )
            )
            .limit(1)
        );
        const key = Schema.decodeUnknownOption(LinearIssueKey)(
          row?.linearIssueId
        );
        const access = yield* connections.access(organizationId);
        if (Option.isNone(key) || Option.isNone(access)) {
          return yield* new DraftFailed({ message: NO_WORK });
        }
        const { issues } = yield* linear.issues(access.value.token, {
          _tag: "Keys",
          keys: [key.value],
        });
        const issue = yield* Arr.head(issues);
        return { _tag: "Issue", title: issue.title } satisfies ShippedWork;
      }).pipe(Effect.orElseFail(draftFailed(NO_WORK)));

    const facts = (tracking: TrackingView) =>
      Effect.gen(function* () {
        const owner = yield* ownerOf(tracking);
        const chat = yield* messages.of(owner.organizationId, tracking.ref);
        const work = yield* tracking.pullRequest
          ? pullOf(owner.organizationId, tracking.pullRequest)
          : issueOf(owner.organizationId, tracking.ref);
        return { ...chat, work, ownerName: owner.name };
      }).pipe(Effect.withSpan("TrackingFacts.facts"));

    return TrackingFacts.of({ facts });
  })
).pipe(Layer.provide(TrackingMessagesLive));
