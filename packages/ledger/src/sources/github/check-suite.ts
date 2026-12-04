import { isOwn } from "@avazal/triggers/github/github-event";
import { Effect, Schema } from "effect";
import { authored } from "./authored";
import {
  actorKey,
  checkSuiteSubject,
  drafted,
  type Mapper,
  occurred,
} from "./drafted";
import { CheckSuitePayload } from "./github-payloads";

export const checkSuite: Mapper = ({ body, origin }) =>
  Effect.map(Schema.decodeUnknown(CheckSuitePayload)(body), (payload) => {
    const { action, check_suite: suite, repository, sender } = payload;
    if (action !== "completed" || isOwn(origin, sender.login)) {
      return [];
    }
    const repo = repository.full_name;
    return [
      drafted(`check_suite:${repo}:${suite.id}:completed`, {
        type: "github.check_suite.completed",
        subject: checkSuiteSubject(repo, suite.id),
        actor: actorKey(sender),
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
