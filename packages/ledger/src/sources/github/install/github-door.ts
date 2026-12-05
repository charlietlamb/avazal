import { createHash } from "node:crypto";
import { Clock, Effect, Either, Option, Redacted, Schema } from "effect";
import { LedgerDatabase } from "../../../db/ledger-database";
import {
  DeliveryTooLarge,
  SignatureRejected,
} from "../../../intake/intake-errors";
import { IntakeLimits } from "../../../intake/intake-limits";
import { DOOR_CHARGE, IntakeRate } from "../../../intake/intake-rate";
import { github } from "../../../intake/schemes/github";
import type { RawDelivery } from "../../../intake/schemes/scheme";
import { IntakeStore } from "../../../intake/store/intake-store";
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

const noticeOf = (event: string, data: typeof Payload.Type) => {
  switch (event) {
    case "installation":
      if (data.action === "deleted") {
        return { state: "revoked" as const };
      }
      if (data.action === "suspend") {
        return { state: "paused" as const };
      }
      return { repos: [] };
    case "installation_repositories":
      return {
        repos: data.repositories_removed?.map(({ id }) => String(id)) ?? [],
        added:
          data.repository_selection === "selected"
            ? (data.repositories_added?.map(({ id }) => String(id)) ?? [])
            : [],
      };
    case "repository":
      return data.repository &&
        (data.action === "deleted" || data.action === "transferred")
        ? { repos: [String(data.repository.id)] }
        : undefined;
    default:
      return;
  }
};

const verify = (
  raw: RawDelivery,
  deliveryBytes: number,
  secret: Redacted.Redacted<string>,
  now: number
) =>
  Effect.gen(function* () {
    if (raw.body.byteLength > deliveryBytes) {
      return yield* new DeliveryTooLarge({ limitBytes: deliveryBytes });
    }
    const result = github(raw, [Redacted.value(secret)], now);
    if (Either.isLeft(result)) {
      return yield* new SignatureRejected({ reason: result.left });
    }
    return result.right.deliveryKey;
  });

export const makeGithubDoor = (secret: Redacted.Redacted<string>) =>
  Effect.gen(function* () {
    const db = yield* LedgerDatabase;
    const intake = yield* IntakeStore;
    const rate = yield* IntakeRate;
    const { deliveryBytes } = yield* IntakeLimits;
    return (raw: RawDelivery) =>
      Effect.gen(function* () {
        const deliveryKey = yield* verify(
          raw,
          deliveryBytes,
          secret,
          yield* Clock.currentTimeMillis
        );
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
        );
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
