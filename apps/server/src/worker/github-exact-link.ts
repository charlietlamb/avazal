import {
  lockNativeAction,
  writeNativeActionReceipt,
} from "@avazal/agents/repositories/native-action-receipt";
import type { Database } from "@avazal/db/client";
import type { GitHubNativeSelection } from "@avazal/schema/ambient/triggers/native-github";
import type { ConversationId } from "@avazal/schema/chat/ids";
import type { WorkItemId } from "@avazal/schema/tasks/work";
import { Effect, type Option, Redacted } from "effect";
import { writeExactDevelopmentLink } from "../routes/work-development-exact-target";
import { lockDevelopmentGrant } from "../routes/work-development-grant";
import { makeGithubRecordedMergeResolver } from "./github-recorded-merge";
import { lockRecordedMergeFact } from "./github-recorded-merge-store";
import { matchGithubTaskReferences } from "./github-task-reference-match";

type Tx = Parameters<typeof lockNativeAction>[0];
type Claim = Parameters<typeof lockNativeAction>[1];
type Actor = Pick<GitHubNativeSelection, "actorUserId" | "organizationId">;
type Reference = Parameters<Parameters<typeof matchGithubTaskReferences>[1]>[0];
interface AuthorizedTarget {
  readonly conversationId: ConversationId;
  readonly workItemId: WorkItemId;
}

interface ExactLinkAuthority {
  readonly authorizeRuleTarget: (
    selection: GitHubNativeSelection,
    workItemId: WorkItemId,
    projectRevision: string
  ) => Effect.Effect<ConversationId | null>;
  readonly lockAuthorizedTarget: (
    tx: Tx,
    selection: GitHubNativeSelection,
    target: AuthorizedTarget,
    projectRevision: string
  ) => Promise<boolean>;
  readonly projectRevision: Parameters<
    typeof makeGithubRecordedMergeResolver<never>
  >[3];
  readonly resolveWorkspaceReference: (
    actor: Actor,
    reference: Reference
  ) => Effect.Effect<Option.Option<WorkItemId>>;
}

export const makeGithubExactLink = (
  db: typeof Database.Service,
  app: Parameters<typeof makeGithubRecordedMergeResolver>[1],
  origin: string
) =>
  Effect.fn("GithubExactLink.prepare")(function* (
    claim: Claim,
    access: ExactLinkAuthority | undefined
  ) {
    if (!access) {
      return null;
    }

    const { selection, event } = claim.input;
    const { actorUserId, organizationId, scope } = selection;
    const actor = { actorUserId, organizationId };
    const resolve = makeGithubRecordedMergeResolver(
      db,
      app,
      origin,
      access.projectRevision
    );
    const recorded = yield* resolve({
      ...actor,
      scope: {
        ...scope,
        installationId: String(scope.installationId),
        repositoryIds: scope.repositoryIds.map(String),
      },
      selector: Redacted.make({
        organizationId,
        installationId: String(event.installationId),
        repositoryId: String(event.repositoryId),
        pullRequestId: String(event.pullRequestId),
        baseRef: event.baseRef,
        mergeSha: event.mergeSha,
      }),
    });
    if (recorded._tag !== "Verified") {
      return null;
    }
    const { fact, authority, projection, text } = Redacted.value(
      recorded.evidence
    );
    if (event.occurredAt.getTime() !== fact.mergedAt.getTime()) {
      return null;
    }

    const match = yield* matchGithubTaskReferences(text, (reference) =>
      access.resolveWorkspaceReference(actor, reference)
    );
    if (match._tag !== "Matched") {
      return null;
    }
    const { workItemId } = match;
    const { projectRevision } = authority;
    const conversationId = yield* access.authorizeRuleTarget(
      selection,
      workItemId,
      projectRevision
    );
    if (!conversationId) {
      return null;
    }

    const target = { ...authority, ...fact, workItemId, expectedRevision: 0 };
    return async (tx: Tx) => {
      const permit = await lockNativeAction(
        tx,
        claim,
        selection.ruleRevision,
        event
      );
      if (permit._tag !== "Permit") {
        return permit._tag === "Existing" ? "replay" : "stale";
      }
      if (
        !(
          (await access.lockAuthorizedTarget(
            tx,
            selection,
            { workItemId, conversationId },
            projectRevision
          )) &&
          (await lockDevelopmentGrant(tx, target)) &&
          (await lockRecordedMergeFact(tx, fact))
        )
      ) {
        return "stale";
      }
      const result = await writeExactDevelopmentLink(
        tx,
        target,
        { conversationId, observedAt: fact.receivedAt },
        projection
      );
      if (result === "linked") {
        await writeNativeActionReceipt(tx, permit, "linked");
      }
      return result;
    };
  });
