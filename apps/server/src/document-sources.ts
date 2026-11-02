import {
  DocumentProviders,
  DocumentWriteRejected,
} from "@avazal/documents/document-providers";
import { DocumentSourceAccess } from "@avazal/documents/source-access";
import {
  DocumentSnapshot,
  DocumentWritePlan,
} from "@avazal/schema/document-sync";
import {
  type DocumentError,
  DocumentInvalid,
  DocumentNotFound,
  DocumentStorageFailed,
} from "@avazal/schema/documents";
import {
  SlackCanvasSource,
  SlackCanvasSourceLive,
} from "@avazal/slack/canvas-source";
import type { WireError } from "@avazal/slack/wire";
import {
  Cache,
  Duration,
  Effect,
  Equal,
  Exit,
  Hash,
  Layer,
  Schema,
} from "effect";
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
const documentError = (error: WireError): DocumentError => {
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

const invalidResponse = () =>
  new DocumentInvalid({
    reason: "Slack returned unsupported document content",
  });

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
const ACCESS_TTL = Duration.minutes(2);
const ACCESS_CAPACITY = 5000;

type Access = Effect.Effect.Success<
  ReturnType<typeof DocumentSourceAccess.Service.check>
>;

class AccessKey implements Equal.Equal {
  readonly memberId: string;
  readonly documentId: string;
  readonly check: Effect.Effect<Access, DocumentError>;

  constructor(
    memberId: string,
    documentId: string,
    check: Effect.Effect<Access, DocumentError>
  ) {
    this.memberId = memberId;
    this.documentId = documentId;
    this.check = check;
  }

  [Equal.symbol](that: Equal.Equal): boolean {
    return (
      that instanceof AccessKey &&
      that.memberId === this.memberId &&
      that.documentId === this.documentId
    );
  }

  [Hash.symbol](): number {
    return Hash.string(`${this.memberId}:${this.documentId}`);
  }
}

const AccessLive = Layer.effect(
  DocumentSourceAccess,
  Effect.gen(function* () {
    const identity = yield* DocumentSourceIdentity;
    const slack = yield* SlackCanvasSource;
    const cache = yield* Cache.makeWith({
      capacity: ACCESS_CAPACITY,
      lookup: (key: AccessKey) => key.check,
      timeToLive: (exit) => (Exit.isFailure(exit) ? Duration.zero : ACCESS_TTL),
    });
    return DocumentSourceAccess.of({
      check: (member, binding) =>
        Effect.gen(function* () {
          if (binding.organizationId !== member.organizationId) {
            return yield* new DocumentNotFound();
          }
          const { caller, canWrite } = yield* identity.resolve(member, binding);
          yield* slack
            .access(caller, binding.remoteObjectId)
            .pipe(Effect.mapError(documentError));
          return {
            canWrite,
            url: `https://app.slack.com/docs/${encodeURIComponent(binding.remoteWorkspaceId)}/${encodeURIComponent(binding.remoteObjectId)}`,
          };
        }).pipe(
          (check) =>
            cache.get(
              new AccessKey(member.memberId, binding.documentId, check)
            ),
          Effect.withSpan("DocumentSourceAccess.check")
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
