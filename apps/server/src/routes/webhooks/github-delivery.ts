import type { LinkedPullRequest } from "@avazal/agents/services/session-links";
import { linkedSessionsIn } from "@avazal/schema/agents/runs/session-links";
import { Either, Option, Schema } from "effect";
import { hmacSha256Matches } from "./signed-body";

const Event = /^[a-z][a-z_]{0,63}$/;
const id = Schema.Positive.pipe(Schema.int());
const GithubId = Schema.Struct({ id });
const Envelope = Schema.Struct({
  action: Schema.optional(Schema.String),
  installation: Schema.optional(GithubId),
  repository: Schema.optional(GithubId),
  ref: Schema.optional(Schema.String),
  ref_type: Schema.optional(Schema.String),
});
const PullRequest = Schema.Struct({
  id,
  number: id,
  state: Schema.Literal("open", "closed"),
  merged: Schema.optional(Schema.Boolean),
  merged_at: Schema.NullOr(Schema.String),
  merge_commit_sha: Schema.NullOr(Schema.String),
  head: Schema.Struct({
    ref: Schema.String,
    sha: Schema.String,
    repo: Schema.NullOr(GithubId),
  }),
  base: Schema.Struct({ ref: Schema.String, repo: GithubId }),
});
const LinkedPull = Schema.Struct({
  html_url: Schema.String,
  title: Schema.String,
  body: Schema.NullOr(Schema.String),
});

const parseEnvelope = Schema.decodeUnknownEither(Schema.parseJson(Envelope));
const parsePullRequest = Schema.decodeUnknownEither(
  Schema.parseJson(Schema.Struct({ pull_request: PullRequest }))
);
const parseLinkedPull = Schema.decodeUnknownOption(
  Schema.parseJson(Schema.Struct({ pull_request: LinkedPull }))
);
const parseDeliveryId = Schema.decodeUnknownEither(Schema.UUID);

const pullState = (pull: typeof PullRequest.Type) => {
  if (pull.merged_at !== null) {
    return "merged" as const;
  }
  return pull.state;
};

const linkedPullRequest = (
  json: string,
  pull: typeof PullRequest.Type
): Option.Option<LinkedPullRequest> =>
  Option.flatMap(parseLinkedPull(json), ({ pull_request }) => {
    const sessions = linkedSessionsIn(pull_request.body ?? "");
    return sessions.length === 0
      ? Option.none()
      : Option.some({
          number: pull.number,
          state: pullState(pull),
          title: pull_request.title,
          url: pull_request.html_url,
          sessions,
        });
  });

export const githubSignatureMatches = (
  secret: string,
  body: Uint8Array,
  signature: string | undefined
) =>
  signature?.startsWith("sha256=") === true &&
  hmacSha256Matches(secret, body, signature.slice(7));

export const githubDeliveryFacts = (
  headers: Readonly<Record<string, string>>,
  body: Uint8Array
) => {
  const delivery = parseDeliveryId(headers["x-github-delivery"]);
  const event = headers["x-github-event"];
  if (Either.isLeft(delivery) || !event || !Event.test(event)) {
    return null;
  }
  const json = new TextDecoder().decode(body);
  const envelope = parseEnvelope(json);
  if (Either.isLeft(envelope)) {
    return null;
  }
  const { action, installation, repository, ref, ref_type } = envelope.right;
  const pr = event === "pull_request" ? parsePullRequest(json) : undefined;
  if (pr && Either.isLeft(pr)) {
    return null;
  }
  return {
    id: delivery.right,
    event,
    installationId: installation ? String(installation.id) : null,
    repositoryId: repository ? String(repository.id) : null,
    facts: {
      action,
      pullRequest: pr?.right.pull_request,
      deletedBranch:
        event === "delete" && ref_type === "branch" ? ref : undefined,
    },
    linked: pr
      ? linkedPullRequest(json, pr.right.pull_request)
      : Option.none<LinkedPullRequest>(),
  };
};
