import { agentRun } from "@avazal/db/schema";
import {
  type GitHubMerge,
  nativeEventKey,
} from "@avazal/schema/ambient/triggers/native-event";
import {
  GitHubNativeInput,
  type GitHubNativeSelection,
} from "@avazal/schema/ambient/triggers/native-github";
import { and, eq } from "drizzle-orm";
import { Effect, Either, Schema } from "effect";
import { hashedRunId } from "../services/run-ids";
import { lockApprovedGithubRule } from "./native-github-rule";
import type { StoreContext } from "./run-store-context";
import { makePrepareRun } from "./run-store-prepare";

const validateInput = Schema.validateEither(GitHubNativeInput);
const ineligible = { _tag: "Ineligible" } as const;

export const makeGithubAdmission = (context: StoreContext) => {
  const { db } = context;
  const prepare = makePrepareRun(context);

  return Effect.fn("RunStore.admitVerifiedNative")(function* (
    event: GitHubMerge,
    selection: GitHubNativeSelection
  ) {
    const input = validateInput({
      _tag: "GitHubExactLink",
      event,
      selection,
    });
    if (Either.isLeft(input)) {
      return ineligible;
    }
    const { organizationId, actorUserId, ruleId, scope } =
      input.right.selection;
    if (
      event.installationId !== scope.installationId ||
      !scope.repositoryIds.includes(event.repositoryId) ||
      !scope.baseRefs.includes(event.baseRef)
    ) {
      return ineligible;
    }
    const runId = hashedRunId(
      organizationId,
      "native",
      ruleId,
      nativeEventKey(event)
    );
    const { sealedRow } = yield* prepare(
      {
        id: runId,
        organizationId,
        requesterUserId: actorUserId,
        executor: "native",
        connectionId: null,
        access: "key",
        harness: "claude",
        title: "GitHub exact link",
        target: null,
        state: "queued",
        externalId: null,
        externalUrl: null,
        source: { _tag: "Direct" },
        bound: false,
        cursor: null,
      },
      { triggerId: ruleId },
      null,
      input.right
    );

    return yield* Effect.promise(() =>
      db.transaction(async (tx) => {
        const enabledAt = await lockApprovedGithubRule(
          tx,
          input.right.selection
        );
        if (enabledAt === null) {
          return ineligible;
        }
        const [existing] = await tx
          .select({ id: agentRun.id })
          .from(agentRun)
          .where(
            and(
              eq(agentRun.id, runId),
              eq(agentRun.organizationId, organizationId),
              eq(agentRun.triggerId, ruleId),
              eq(agentRun.nativeKind, "github")
            )
          );
        if (existing) {
          return { _tag: "Existing", runId } as const;
        }
        if (event.occurredAt < enabledAt) {
          return ineligible;
        }
        const [inserted] = await tx
          .insert(agentRun)
          .values(sealedRow)
          .onConflictDoNothing({ target: agentRun.id })
          .returning({ id: agentRun.id });
        return { _tag: inserted ? "Admitted" : "Existing", runId } as const;
      })
    );
  });
};
