import { Effect, Schema } from "effect";
import { authored } from "./authored";
import {
  actorKey,
  checkRefs,
  checkRunSubject,
  checkSuiteSubject,
  drafted,
  type Mapper,
  occurred,
} from "./drafted";
import {
  type Account,
  CheckRunPayload,
  CheckSuitePayload,
} from "./github-payloads";

interface Check {
  readonly app:
    | { readonly slug?: string; readonly name?: string }
    | null
    | undefined;
  readonly at: string | null | undefined;
  readonly conclusion: string | null | undefined;
  readonly fields: Readonly<Record<string, unknown>>;
  readonly id: number;
  readonly kind: "check_suite" | "check_run";
  readonly label: string;
  readonly pulls: readonly { readonly number: number }[] | undefined;
  readonly repo: string;
  readonly sender: Account;
  readonly sha: string;
  readonly subject: string;
  readonly url?: string | null | undefined;
}

const checkDraft = (check: Check) =>
  drafted(`${check.kind}:${check.repo}:${check.id}:completed`, {
    type: `github.${check.kind}.completed`,
    subject: check.subject,
    actor: actorKey(check.sender),
    refs: checkRefs(check.repo, check.sha, check.pulls),
    ...occurred(check.at),
    ...(check.url ? { url: check.url } : {}),
    ...authored(
      check.sender,
      {
        owner: {
          "data.repo": check.repo,
          "data.sha": check.sha,
          "data.conclusion": check.conclusion,
          "data.app": check.app?.slug,
          "data.appName": check.app?.name,
          "data.pullRequests": check.pulls?.map(({ number }) => number),
          ...check.fields,
        },
        human: {},
      },
      `${check.label} ${check.conclusion ?? "completed"} on ${check.sha.slice(0, 7)}`
    ),
  });

export const checkSuite: Mapper = ({ body }) =>
  Effect.map(
    Schema.decodeUnknown(CheckSuitePayload)(body),
    ({ action, check_suite: suite, repository, sender }) =>
      action === "completed"
        ? [
            checkDraft({
              kind: "check_suite",
              subject: checkSuiteSubject(repository.full_name, suite.id),
              id: suite.id,
              repo: repository.full_name,
              sender,
              sha: suite.head_sha,
              at: suite.updated_at,
              label: "Checks",
              conclusion: suite.conclusion,
              pulls: suite.pull_requests,
              app: suite.app,
              fields: {
                "data.branch": suite.head_branch,
                "data.status": suite.status,
              },
            }),
          ]
        : []
  );

export const checkRun: Mapper = ({ body }) =>
  Effect.map(
    Schema.decodeUnknown(CheckRunPayload)(body),
    ({ action, check_run: run, repository, sender }) =>
      action === "completed"
        ? [
            checkDraft({
              kind: "check_run",
              subject: checkRunSubject(repository.full_name, run.id),
              id: run.id,
              repo: repository.full_name,
              sender,
              sha: run.head_sha,
              at: run.completed_at,
              label: run.name,
              conclusion: run.conclusion,
              pulls: run.pull_requests,
              app: run.app,
              url: run.html_url,
              fields: {
                "data.branch": run.check_suite?.head_branch,
                "data.status": run.status,
                "data.name": run.name,
                "data.startedAt": run.started_at,
                "data.completedAt": run.completed_at,
              },
            }),
          ]
        : []
  );
