import { Database } from "@avazal/db/client";
import type { githubDelivery } from "@avazal/db/schema";
import { Effect, Option } from "effect";
import { readGithubPullByRepositoryId } from "../routes/github-development-provider";
import {
  decodeMergedPull,
  githubMergeCandidate,
} from "./github-merge-candidate";
import { githubMergeFactStore } from "./github-merge-fact-store";

export const makeGithubMergeFacts = (
  app: Parameters<typeof readGithubPullByRepositoryId>[0],
  origin: string
) =>
  Effect.gen(function* () {
    const store = githubMergeFactStore(yield* Database);

    return Effect.fn("GithubMergeFacts.recordDelivery")(function* (
      delivery: typeof githubDelivery.$inferSelect
    ) {
      const { installationId, repositoryId, event, facts, receivedAt } =
        delivery;
      if (event !== "pull_request" || !installationId || !repositoryId) {
        return;
      }
      const candidate = githubMergeCandidate(facts);
      if (
        Option.isNone(candidate) ||
        String(candidate.value.base.repo.id) !== repositoryId
      ) {
        return;
      }
      const pull = candidate.value;
      const identity = {
        installationId,
        repositoryId,
        pullRequestId: String(pull.id),
        mergeSha: pull.merge_commit_sha,
      };
      const grant = yield* store.pendingGrant(identity, receivedAt);
      if (!grant) {
        return;
      }
      const response = yield* readGithubPullByRepositoryId(
        app,
        origin,
        grant,
        repositoryId,
        pull.number
      ).pipe(Effect.catchTag("Forbidden", () => Effect.succeed(null)));
      const verified = decodeMergedPull(response);
      if (
        Option.isNone(verified) ||
        verified.value.id !== pull.id ||
        verified.value.base.ref !== pull.base.ref ||
        verified.value.merge_commit_sha !== pull.merge_commit_sha ||
        verified.value.merged_at.getTime() !== pull.merged_at.getTime()
      ) {
        return;
      }
      yield* store.record(delivery, grant, {
        ...identity,
        baseRef: verified.value.base.ref,
        pullRequestNumber: verified.value.number,
        mergedAt: verified.value.merged_at,
        receivedAt,
      });
    });
  });
