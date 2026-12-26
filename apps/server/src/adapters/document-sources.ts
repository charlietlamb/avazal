import type { documentBinding } from "@avazal/db/schema";
import {
  DocumentProviders,
  DocumentWriteRejected,
} from "@avazal/documents/sources/document-providers";
import { DocumentSourceAccess } from "@avazal/documents/sources/source-access";
import {
  type DocumentError,
  DocumentInvalid,
  DocumentNotFound,
  DocumentStorageFailed,
} from "@avazal/schema/documents/documents";
import {
  DocumentSnapshot,
  DocumentWritePlan,
} from "@avazal/schema/documents/sync";
import type { Member } from "@avazal/schema/principal";
import { slackFileUrl } from "@avazal/schema/refs/parsers/slack";
import {
  SlackCanvasSource,
  SlackCanvasSourceLive,
  UNRECOGNIZED_EXPORT,
} from "@avazal/slack/canvas/canvas-source";
import { SLACK_NOT_VISIBLE_ERRORS } from "@avazal/slack/transport/error-codes";
import type { WireError } from "@avazal/slack/transport/wire";
import { Config, Duration, Effect, Layer, Schema } from "effect";
import { accessConfirmations } from "./access-confirmations";
import { makeDenialCache } from "./denial-cache";
import { documentAccessStore } from "./document-access-store";
import {
  DocumentSourceIdentity,
  DocumentSourceIdentityLive,
} from "./document-source-identity";

const inaccessible = new Set([
  "canvas_not_found",
  "file_not_found",
  "access_denied",
  "no_permission",
  "not_authed",
]);
const invalidResponse = () =>
  new DocumentInvalid({
    reason: "Slack returned unsupported document content",
  });

const documentError = (error: WireError): DocumentError => {
  if (error._tag === "SlackApiError" && error.error === UNRECOGNIZED_EXPORT) {
    return invalidResponse();
  }
  if (
    error._tag === "AuthRevoked" ||
    (error._tag === "SlackApiError" && inaccessible.has(error.error))
  ) {
    return new DocumentNotFound();
  }
  if (error._tag === "SlackApiError" && error.error === "missing_scope") {
    return new DocumentInvalid({
      reason: "Reconnect Slack to grant canvas access",
    });
  }
  return new DocumentStorageFailed({
    reason:
      error._tag === "OutcomeUnknown"
        ? "Slack may have applied this edit. Readback is required before retrying."
        : "Slack could not complete this operation",
  });
};
const accessError = (error: WireError) =>
  error._tag === "SlackApiError" && SLACK_NOT_VISIBLE_ERRORS.has(error.error)
    ? new DocumentNotFound()
    : documentError(error);
const writeError = (error: WireError) =>
  error._tag === "SlackApiError" &&
  [
    "no_permission",
    "access_denied",
    "missing_scope",
    "canvas_not_found",
    "file_not_found",
    "canvas_editing_failed",
  ].includes(error.error)
    ? new DocumentWriteRejected({
        reason: "Slack refused this edit without changing the canvas",
      })
    : documentError(error);

const busy = (error: WireError) =>
  error._tag === "RateLimited" || error._tag === "Transient";

const ProvidersLive = Layer.effect(
  DocumentProviders,
  Effect.gen(function* () {
    const identity = yield* DocumentSourceIdentity;
    const slack = yield* SlackCanvasSource;
    return DocumentProviders.of({
      read: (member, source) =>
        Effect.gen(function* () {
          const { caller } = yield* identity.resolve(member, source);
          const remote = yield* slack
            .read(caller, source.remoteObjectId)
            .pipe(Effect.mapError(documentError));
          return yield* Schema.decodeUnknown(DocumentSnapshot)(remote).pipe(
            Effect.orElseFail(invalidResponse)
          );
        }).pipe(Effect.withSpan("DocumentProviders.read")),
      plan: (member, source, request) =>
        Effect.gen(function* () {
          const { caller, canWrite } = yield* identity.resolve(member, source);
          if (!canWrite) {
            return yield* new DocumentInvalid({
              reason: "Reconnect Slack to grant canvas write access",
            });
          }
          const plan = yield* slack
            .plan(caller, source.remoteObjectId, request)
            .pipe(Effect.mapError(documentError));
          return yield* Schema.decodeUnknown(DocumentWritePlan)(plan).pipe(
            Effect.orElseFail(invalidResponse)
          );
        }).pipe(Effect.withSpan("DocumentProviders.plan")),
      applyStep: (member, source, step) =>
        Effect.gen(function* () {
          const { caller, canWrite } = yield* identity
            .resolve(member, source)
            .pipe(
              Effect.mapError(
                () =>
                  new DocumentWriteRejected({
                    reason:
                      "Source access could not be confirmed before writing",
                  })
              )
            );
          if (!canWrite) {
            return yield* new DocumentWriteRejected({
              reason: "Reconnect Slack to grant canvas write access",
            });
          }
          yield* slack.applyStep(caller, source.remoteObjectId, step).pipe(
            Effect.tapError((error) =>
              Effect.logWarning("Slack canvas write failed").pipe(
                Effect.annotateLogs({
                  step: step._tag,
                  error:
                    error._tag === "SlackApiError" ? error.error : error._tag,
                })
              )
            ),
            Effect.mapError(writeError)
          );
        }).pipe(Effect.withSpan("DocumentProviders.applyStep")),
      verify: (member, source, expected) =>
        Effect.gen(function* () {
          const { caller } = yield* identity.resolve(member, source);
          const remote = yield* slack
            .verify(caller, source.remoteObjectId, expected)
            .pipe(Effect.mapError(documentError));
          const snapshot = yield* Schema.decodeUnknown(DocumentSnapshot)(
            remote.snapshot
          ).pipe(Effect.orElseFail(invalidResponse));
          return { matches: remote.matches, snapshot };
        }).pipe(Effect.withSpan("DocumentProviders.verify")),
    });
  })
);
const AccessLive = Layer.scoped(
  DocumentSourceAccess,
  Effect.gen(function* () {
    const identity = yield* DocumentSourceIdentity;
    const slack = yield* SlackCanvasSource;
    const fresh = yield* Config.integer("DOCUMENT_ACCESS_FRESH_SECONDS").pipe(
      Config.map(Duration.seconds),
      Config.withDefault(Duration.minutes(5))
    );
    const store = yield* documentAccessStore;
    const confirmed = accessConfirmations(
      store,
      busy,
      fresh,
      yield* Effect.scope
    );
    const denials = yield* makeDenialCache<DocumentError>(
      fresh,
      (error) => error._tag === "DocumentNotFound"
    );
    const live = (
      member: Member,
      binding: typeof documentBinding.$inferSelect,
      revalidate: boolean
    ) =>
      Effect.gen(function* () {
        if (binding.organizationId !== member.organizationId) {
          return yield* new DocumentNotFound();
        }
        const { caller, canWrite } = yield* identity.authorize(member, binding);
        const key = {
          userId: member.userId,
          workspaceId: binding.workspaceId,
          remoteObjectId: binding.remoteObjectId,
        };
        const authenticated = yield* caller.pipe(
          Effect.tapError((error) =>
            error._tag === "AuthRevoked" ? store.forget(key) : Effect.void
          ),
          Effect.mapError(documentError)
        );
        yield* confirmed(
          key,
          slack.access(authenticated, binding.remoteObjectId),
          revalidate
        ).pipe(Effect.mapError(accessError));
        return {
          canWrite,
          url: slackFileUrl(
            encodeURIComponent(binding.remoteWorkspaceId),
            encodeURIComponent(binding.remoteObjectId)
          ),
        };
      });
    return DocumentSourceAccess.of({
      check: (member, binding, revalidate = false) =>
        (revalidate
          ? denials(
              `${member.userId}:${binding.workspaceId}:${binding.remoteObjectId}`,
              live(member, binding, true)
            )
          : live(member, binding, false)
        ).pipe(
          Effect.withSpan("DocumentSourceAccess.check", {
            attributes: { "access.mode": revalidate ? "list" : "direct" },
          })
        ),
    });
  })
);

export const DocumentSourcesLive = Layer.mergeAll(
  ProvidersLive,
  AccessLive
).pipe(
  Layer.provideMerge(DocumentSourceIdentityLive),
  Layer.provide(SlackCanvasSourceLive)
);
