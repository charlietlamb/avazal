import { HarnessKeys } from "@avazal/agents/repositories/harness-keys";
import { Database } from "@avazal/db/client";
import { LinearConnections } from "@avazal/linear/repositories/linear-connections";
import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import type { CredentialView } from "@avazal/schema/agents/runs/credentials-api";
import { TrackingLinkTarget } from "@avazal/schema/assistant/tracking";
import { DefaultAgent } from "@avazal/schema/chat/messages/saved";
import type { LinearIssue } from "@avazal/schema/linear/linear";
import type { Member } from "@avazal/schema/principal";
import type { SlackOption } from "@avazal/schema/slack/blocks";
import type { GithubCandidate } from "@avazal/schema/tasks/work";
import { plain } from "@avazal/slack/render/text";
import { Duration, Effect, Layer, Option, Schema } from "effect";
import { githubApiOrigin, githubAppConfig } from "../routes/github-app";
import { githubCandidates } from "../routes/github-candidates";
import { makeLinearAccess } from "../routes/linear-access";
import { workDevelopmentStore } from "../routes/work-development-store";
import { AssistantPicks } from "./assistant-intents";

const SOURCE_BUDGET = Duration.millis(1200);
const VALUE_MAX = 150;
const DONE_STATES = new Set(["completed", "canceled"]);

const encodeAgent = Schema.encodeSync(Schema.parseJson(DefaultAgent));
const encodeLink = Schema.encodeSync(Schema.parseJson(TrackingLinkTarget));

const option = (label: string, value: string): SlackOption => ({
  text: plain(label, 75),
  value,
});

const fits = ({ value }: SlackOption) => value.length <= VALUE_MAX;

const AVAZAL = option("Avazal · Credits", encodeAgent("avazal"));

const agentOption = (key: CredentialView) =>
  option(
    `${HARNESS_INFO[key.harness].name} · ${key.label}`,
    encodeAgent({ credentialId: key.id, targetId: key.targets[0]?.id ?? null })
  );

const issueOption = (workspace: string) => (issue: LinearIssue) =>
  option(
    `${issue.identifier} · ${issue.title}`,
    encodeLink({
      _tag: "Issue",
      objectRef: {
        _tag: "LinearIssue",
        workspace,
        identifier: issue.identifier,
      },
    })
  );

const pullOption = (pull: GithubCandidate) =>
  option(
    `PR #${pull.number} · ${pull.title}`,
    encodeLink({ _tag: "PullRequest", url: pull.url })
  );

const bounded = <E, R>(
  source: string,
  read: Effect.Effect<readonly SlackOption[], E, R>
) =>
  read.pipe(
    Effect.map((options) => options.filter(fits)),
    Effect.timeout(SOURCE_BUDGET),
    Effect.catchAllCause((cause) =>
      Effect.as(
        Effect.logWarning("picker source unavailable", cause).pipe(
          Effect.annotateLogs({ source })
        ),
        []
      )
    ),
    Effect.withSpan(`AssistantPicks.${source}`)
  );

export const AssistantPicksLive = Layer.effect(
  AssistantPicks,
  Effect.gen(function* () {
    const keys = yield* HarnessKeys;
    const connections = yield* LinearConnections;
    const linear = yield* makeLinearAccess;
    const developments = workDevelopmentStore(yield* Database);
    const app = yield* githubAppConfig;
    const origin = yield* githubApiOrigin;

    const agents = (member: Member) =>
      Effect.map(keys.list(member), (listed) => [
        AVAZAL,
        ...listed.filter(({ status }) => status === "ok").map(agentOption),
      ]);

    const issues = (member: Member) =>
      Effect.flatMap(
        connections.access(member.organizationId),
        Option.match({
          onNone: () => Effect.succeed([]),
          onSome: ({ token, workspace }) =>
            linear.mine(member).pipe(
              Effect.flatMap((scope) => linear.provider.issues(token, scope)),
              Effect.map(({ issues: found }) =>
                found
                  .filter(({ state }) => !DONE_STATES.has(state.type))
                  .map(issueOption(workspace.urlKey))
              )
            ),
        })
      );

    const pulls = (member: Member) =>
      Option.match(app, {
        onNone: () => Effect.succeed([]),
        onSome: (github) =>
          developments.listGrants(member.organizationId).pipe(
            Effect.flatMap((grants) =>
              githubCandidates(github, origin, grants)
            ),
            Effect.map((found) =>
              found.filter(({ kind }) => kind === "pull").map(pullOption)
            )
          ),
      });

    return AssistantPicks.of({
      forAsk: (member) =>
        Effect.all(
          {
            agents: bounded("agents", agents(member)),
            issues: bounded("issues", issues(member)),
            pulls: bounded("pulls", pulls(member)),
          },
          { concurrency: "unbounded" }
        ).pipe(
          Effect.map(({ agents: found, issues: open, pulls: prs }) => ({
            agents: found,
            issues: open,
            ships: [...prs, ...open],
          }))
        ),
    });
  })
);
