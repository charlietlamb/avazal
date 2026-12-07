import { createHash } from "node:crypto";
import { Effect, Option, type Redacted, Schema } from "effect";
import { LedgerDatabase } from "../../../db/ledger-database";
import { makeDeliveryGuard } from "../../../intake/delivery-guard";
import { DOOR_CHARGE, IntakeRate } from "../../../intake/intake-rate";
import { github } from "../../../intake/schemes/github";
import type { RawDelivery } from "../../../intake/schemes/scheme";
import { IntakeStore } from "../../../intake/store/intake-store";
import { githubScopeOf } from "../../../schema/github-scope";
import { inGithubScope } from "../github-scope-filter";
import { applyGithubNotice, githubTarget } from "./github-ingress-store";

const Id = Schema.Positive.pipe(Schema.int());
const Repo = Schema.Struct({ id: Id });
const Payload = Schema.parseJson(
  Schema.Struct({
    action: Schema.optional(Schema.String),
    installation: Schema.Struct({ id: Id, account: Schema.optional(Repo) }),
    repository: Schema.optional(Schema.Struct({ id: Id, owner: Repo })),
    repository_selection: Schema.optional(Schema.String),
    repositories_added: Schema.optional(Schema.Array(Repo)),
    repositories_removed: Schema.optional(Schema.Array(Repo)),
  })
);
const decode = Schema.decodeUnknownOption(Payload);
const decoder = new TextDecoder();
const mapped = new Set([
  "pull_request",
  "pull_request_review",
  "issues",
  "issue_comment",
  "push",
  "check_suite",
  "deployment",
  "deployment_status",
]);

const inScope =
  (event: string, body: string) =>
  ({ scope }: { readonly scope: unknown }) =>
    inGithubScope(githubScopeOf(scope), event, body);

const idsOf = (repos: readonly { readonly id: number }[] | undefined) =>
  repos?.map(({ id }) => String(id)) ?? [];

const repositoryNotice = ({ action, repository }: typeof Payload.Type) => {
  const repos = repository ? [String(repository.id)] : [];
  if (action === "deleted" || action === "transferred") {
    return { repos };
  }
  return action === "created" ? { repos: [], created: repos } : undefined;
};

const noticeOf = (event: string, data: typeof Payload.Type) => {
  switch (event) {
    case "installation":
      if (data.action === "deleted") {
        return { state: "revoked" as const };
      }
      if (data.action === "suspend") {
        return { state: "paused" as const, repos: [] };
      }
      if (data.action === "unsuspend") {
        return { state: "active" as const, repos: [] };
      }
      return { repos: [] };
    case "installation_repositories":
      return {
        repos: idsOf(data.repositories_removed),
        added:
          data.repository_selection === "selected"
            ? idsOf(data.repositories_added)
            : [],
      };
    case "repository":
      return data.repository ? repositoryNotice(data) : undefined;
    default:
      return;
  }
};

export const makeGithubDoor = (secret: Redacted.Redacted<string>) =>
  Effect.gen(function* () {
    const db = yield* LedgerDatabase;
    const intake = yield* IntakeStore;
    const rate = yield* IntakeRate;
    const guard = yield* makeDeliveryGuard;
    return (raw: RawDelivery) =>
      Effect.gen(function* () {
        yield* guard.sized(raw);
        const deliveryKey = yield* guard.signed(raw, github, [secret]);
        const body = decoder.decode(raw.body);
        const data = decode(body);
        const event = raw.headers["x-github-event"] ?? "";
        if (Option.isNone(data)) {
          return;
        }
        const id = String(data.value.installation.id);
        const digest = createHash("sha256").update(raw.body).digest("hex");
        const notice = noticeOf(event, data.value);
        if (notice) {
          yield* applyGithubNotice(db, id, digest, notice);
          return;
        }

        const repo = data.value.repository;
        if (!(repo && mapped.has(event))) {
          return;
        }
        const target = String(repo.id);
        const binding = yield* githubTarget(
          db,
          id,
          target,
          String(repo.owner.id)
        ).pipe(Effect.map(Option.filter(inScope(event, body))));
        if (Option.isNone(binding)) {
          return;
        }
        const { org_id, source_id, generation } = binding.value;
        yield* rate.take(org_id, DOOR_CHARGE);
        return yield* intake.store(org_id, {
          sourceId: source_id,
          target,
          targetGeneration: generation,
          deliveryKey: digest,
          payload: {
            body,
            headers: {
              "x-github-event": event,
              "x-github-delivery": deliveryKey,
            },
          },
        });
      }).pipe(Effect.withSpan("GithubDoor.receive"));
  });
