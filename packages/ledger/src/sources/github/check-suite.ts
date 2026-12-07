import { Effect, Schema } from "effect";
import { authored } from "./authored";
import {
  actorKey,
  checkSuiteSubject,
  commitSubject,
  drafted,
  type Mapper,
  occurred,
  pullSubject,
} from "./drafted";
import { CheckSuitePayload } from "./github-payloads";

export const checkSuite: Mapper = ({ body }) =>
  Effect.map(Schema.decodeUnknown(CheckSuitePayload)(body), (payload) => {
    const { action, check_suite: suite, repository, sender } = payload;
    if (action !== "completed") {
      return [];
    }
    const repo = repository.full_name;
    const pulls = suite.pull_requests ?? [];
    return [
      drafted(`check_suite:${repo}:${suite.id}:completed`, {
        type: "github.check_suite.completed",
        subject: checkSuiteSubject(repo, suite.id),
        actor: actorKey(sender),
        refs: [
          { to: commitSubject(repo, suite.head_sha), rel: "checks" },
          ...(pulls.length === 1
            ? pulls.map(({ number }) => ({
                to: pullSubject(repo, number),
                rel: "child_of",
              }))
            : []),
        ],
        ...occurred(suite.updated_at),
        ...authored(
          sender,
          {
            owner: {
              "data.repo": repo,
              "data.sha": suite.head_sha,
              "data.branch": suite.head_branch,
              "data.status": suite.status,
              "data.conclusion": suite.conclusion,
              "data.app": suite.app?.slug,
              "data.pullRequests": suite.pull_requests?.map(
                ({ number }) => number
              ),
            },
            human: {},
          },
          `Checks ${suite.conclusion ?? "completed"} on ${suite.head_sha.slice(0, 7)}`
        ),
      }),
    ];
  });
