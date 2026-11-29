import { HarnessKeys } from "@avazal/agents/repositories/harness-keys";
import type { DescribeInDm } from "@avazal/ambient/domain/jobs";
import { Triggers } from "@avazal/ambient/services/triggers";
import { SlackSurfaces } from "@avazal/chat/ports/slack-surfaces";
import { ChatReads } from "@avazal/chat/repositories/chat-reads";
import { Database } from "@avazal/db/client";
import { chatConversation } from "@avazal/db/schema";
import { permits } from "@avazal/schema/access/org-permissions";
import {
  conditionsOf,
  pickOf,
  type TriggerDraft,
} from "@avazal/schema/ambient/triggers/trigger";
import type { Member } from "@avazal/schema/principal";
import type { BotMessage } from "@avazal/schema/slack/messages";
import {
  DESCRIBE_TEXT_MAX,
  renderClarify,
  renderDescribed,
  renderDescribeLimited,
  renderDescribeOff,
  renderDescribeRefused,
  renderDescribeSaved,
} from "@avazal/slack/render/describe";
import type { RuleNames, RuleShape } from "@avazal/slack/render/rule-sentence";
import { and, eq, inArray } from "drizzle-orm";
import { Config, Context, Effect, Layer, Match } from "effect";
import { WorkspaceFeatures } from "../workspace-features/workspace-features";
import { BotDms } from "./bot-dms";

const AppOrigin = Config.string("AVAZAL_APP_ORIGIN").pipe(
  Config.withDefault("https://www.avazal.com")
);

const TOO_LONG = {
  _tag: "Clarify",
  question: `That's more than I can read at once. Describe the rule in under ${DESCRIBE_TEXT_MAX.toLocaleString("en")} characters.`,
  choices: [],
} as const;

const isPlace = (id: string) => !id.startsWith("@");

const conversationIdsOf = (rule: RuleShape) => [
  ...conditionsOf(rule.when).flatMap(({ fieldId, op }) =>
    fieldId === "where" && op._tag === "Is" ? op.values.filter(isPlace) : []
  ),
  ...(rule.when._tag === "Schedule" ? rule.when.reads : []),
  ...(rule.routes ?? []).flatMap((route) =>
    route._tag === "Thread" ? [] : [route.conversationId]
  ),
];

type CreateError = Effect.Effect.Error<
  ReturnType<Context.Tag.Service<typeof Triggers>["create"]>
>;

export const refusalOf = (
  actor: Member,
  draft: TriggerDraft,
  error: CreateError
) => {
  if (error._tag !== "Forbidden") {
    return error.message;
  }
  return draft.scope === "team" && !permits(actor.role, { agent: ["manage"] })
    ? "only workspace admins can save team rules"
    : "you can't post to one of those conversations";
};

export class DmDescribe extends Context.Tag("@avazal/server/DmDescribe")<
  DmDescribe,
  { readonly run: (job: DescribeInDm) => Effect.Effect<void> }
>() {}

export const DmDescribeLive = Layer.effect(
  DmDescribe,
  Effect.gen(function* () {
    const triggers = yield* Triggers;
    const surfaces = yield* SlackSurfaces;
    const features = yield* WorkspaceFeatures;
    const keys = yield* HarnessKeys;
    const reads = yield* ChatReads;
    const db = yield* Database;
    const dms = yield* BotDms;
    const links = { web: yield* AppOrigin };

    const agentName = (
      member: Member,
      { agent }: Pick<TriggerDraft, "agent">
    ) => {
      const pick = pickOf(agent);
      return pick === null
        ? Effect.succeed("Avazal")
        : Effect.map(
            keys.list(member),
            (views) =>
              views.find((view) => view.id === pick.credentialId)?.label ??
              "Your agent"
          );
    };

    const namesOf = (
      job: DescribeInDm,
      rule: RuleShape & Pick<TriggerDraft, "agent">
    ) =>
      Effect.gen(function* () {
        const ids = conversationIdsOf(rule);
        const rows =
          ids.length === 0
            ? []
            : yield* Effect.promise(() =>
                db
                  .select({
                    id: chatConversation.id,
                    externalId: chatConversation.externalId,
                  })
                  .from(chatConversation)
                  .where(
                    and(
                      eq(chatConversation.workspaceId, job.workspaceId),
                      inArray(chatConversation.id, ids)
                    )
                  )
              );
        return {
          agent: yield* agentName(job.actor, rule),
          channels: new Map(rows.map((row) => [row.id, row.externalId])),
        } satisfies RuleNames;
      });

    const workspaceName = (job: DescribeInDm) =>
      Effect.map(
        reads.workspaces(job.actor),
        (connections) =>
          connections.find(({ workspace }) => workspace.id === job.workspaceId)
            ?.workspace.name ?? "your workspace"
      );

    const deliver = (job: DescribeInDm, message: BotMessage) =>
      job.clickId === undefined
        ? Effect.asVoid(
            surfaces.postBlocks(
              {
                workspaceId: job.workspaceId,
                userExternalId: job.userExternalId,
              },
              message
            )
          )
        : surfaces.updateBlocks(
            {
              workspaceId: job.workspaceId,
              channel: job.channel,
              ts: job.ts,
            },
            message
          );

    const describe = (job: DescribeInDm, text: string) =>
      Effect.gen(function* () {
        if (text.trim().length > DESCRIBE_TEXT_MAX) {
          return renderClarify(TOO_LONG, "");
        }
        const reply = yield* triggers.describe(job.actor, {
          text: text.trim(),
        });
        if (reply._tag === "Clarify") {
          return renderClarify(reply, text);
        }
        return renderDescribed(
          { draft: reply.draft, notes: reply.notes, words: text },
          yield* namesOf(job, reply.draft),
          links
        );
      }).pipe(
        Effect.catchTag("RateLimited", ({ retryAfterSeconds }) =>
          Effect.succeed(renderDescribeLimited(retryAfterSeconds))
        )
      );

    const save = (job: DescribeInDm, draft: TriggerDraft) =>
      Effect.gen(function* () {
        const names = yield* namesOf(job, draft);
        return yield* triggers.create(job.actor, draft).pipe(
          Effect.map((saved) => renderDescribeSaved(saved, names, links)),
          Effect.catchAll((error) =>
            Effect.succeed(
              renderDescribeRefused(
                {
                  draft,
                  reason: refusalOf(job.actor, draft, error),
                  words: draft.name,
                },
                names,
                links
              )
            )
          )
        );
      });

    const run = (job: DescribeInDm) =>
      Effect.gen(function* () {
        const to = {
          workspaceId: job.workspaceId,
          userExternalId: job.userExternalId,
        };
        if (!(yield* dms.isBotDm(to, job.channel))) {
          return yield* Effect.logWarning("dm describe outside the bot dm");
        }
        const on = yield* features.enabled(
          job.actor.organizationId,
          "triggers"
        );
        const message = on
          ? yield* Match.valueTags(job.step, {
              Describe: ({ text }) => describe(job, text),
              Save: ({ draft }) => save(job, draft),
            })
          : renderDescribeOff(yield* workspaceName(job));
        yield* deliver(job, message);
      }).pipe(
        Effect.catchAll((error) =>
          Effect.logWarning("dm describe reply not delivered").pipe(
            Effect.annotateLogs({ reason: error._tag })
          )
        ),
        Effect.withSpan("DmDescribe.run"),
        Effect.annotateLogs({ step: job.step._tag })
      );

    return DmDescribe.of({ run });
  })
);
