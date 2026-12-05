import { awsClient } from "@avazal/config";
import {
  DecryptCommand,
  GenerateDataKeyCommand,
  KMSClient,
} from "@aws-sdk/client-kms";
import { fromTemporaryCredentials } from "@aws-sdk/credential-providers";
import {
  Config,
  Effect,
  Layer,
  Option,
  Predicate,
  Redacted,
  Schedule,
} from "effect";
import { KeyUnavailable } from "../errors";
import type { KeyScope } from "../scopes/scope";
import { KeyProvider } from "./key-provider";

const KmsConfig = Config.all({
  keyId: Config.string("DATA_KMS_KEY_ID"),
  client: awsClient("KMS"),
  roleArn: Config.option(Config.nonEmptyString("DATA_KMS_ROLE_ARN")),
});

const ROLE_SESSION = "data-keys";

const RETRY = Schedule.exponential("100 millis").pipe(
  Schedule.jittered,
  Schedule.intersect(Schedule.recurs(3))
);

const PERMANENT = new Set([
  "AccessDeniedException",
  "DisabledException",
  "IncorrectKeyException",
  "InvalidCiphertextException",
  "InvalidKeyUsageException",
  "KMSInvalidStateException",
  "NotFoundException",
]);

export const isRetryable = (cause: unknown) =>
  !(
    Predicate.hasProperty(cause, "name") &&
    Predicate.isString(cause.name) &&
    PERMANENT.has(cause.name)
  );

const context = (scope: KeyScope) => ({ scope });

const MULTI_REGION_ARN = /^arn:aws:kms:[^:]+:(\d+):key\/(mrk-[0-9a-f]+)$/;

export const regionalKeyId = (stored: string, region: string) => {
  const match = MULTI_REGION_ARN.exec(stored);
  return match === null
    ? stored
    : `arn:aws:kms:${region}:${match[1]}:key/${match[2]}`;
};

const takePlaintext = (plaintext: Uint8Array | undefined) => {
  if (plaintext === undefined) {
    return Effect.fail(
      new KeyUnavailable({ reason: "kms returned no plaintext", cause: null })
    );
  }
  const copy = Buffer.from(plaintext);
  plaintext.fill(0);
  return Effect.succeed(Redacted.make(copy));
};

export const KmsKeyProviderLive = Layer.scoped(
  KeyProvider,
  Effect.gen(function* () {
    const config = yield* KmsConfig;
    const client = yield* Effect.acquireRelease(
      Effect.sync(
        () =>
          new KMSClient({
            ...config.client,
            ...Option.match(config.roleArn, {
              onNone: () => ({}),
              onSome: (RoleArn) => ({
                credentials: fromTemporaryCredentials({
                  params: { RoleArn, RoleSessionName: ROLE_SESSION },
                  clientConfig: { region: config.client.region },
                }),
              }),
            }),
          })
      ),
      (created) => Effect.sync(() => created.destroy())
    );
    const send = <A>(reason: string, run: () => Promise<A>) =>
      Effect.tryPromise({
        try: run,
        catch: (cause) => new KeyUnavailable({ reason, cause }),
      }).pipe(
        Effect.retry({
          schedule: RETRY,
          while: (error) => isRetryable(error.cause),
        })
      );

    return KeyProvider.of({
      generate: (scope) =>
        Effect.gen(function* () {
          const result = yield* send("kms generate data key failed", () =>
            client.send(
              new GenerateDataKeyCommand({
                KeyId: config.keyId,
                KeySpec: "AES_256",
                EncryptionContext: context(scope),
              })
            )
          );
          if (result.CiphertextBlob === undefined) {
            return yield* new KeyUnavailable({
              reason: "kms returned no wrapped key",
              cause: null,
            });
          }
          return {
            masterKeyId: result.KeyId ?? config.keyId,
            plaintext: yield* takePlaintext(result.Plaintext),
            wrapped: result.CiphertextBlob,
          };
        }).pipe(
          Effect.withSpan("KmsKeyProvider.generate"),
          Effect.annotateLogs({ scope })
        ),
      unwrap: (scope, masterKeyId, wrapped) =>
        send("kms decrypt failed", () =>
          client.send(
            new DecryptCommand({
              CiphertextBlob: wrapped,
              KeyId: regionalKeyId(masterKeyId, config.client.region),
              EncryptionContext: context(scope),
            })
          )
        ).pipe(
          Effect.flatMap((result) => takePlaintext(result.Plaintext)),
          Effect.withSpan("KmsKeyProvider.unwrap"),
          Effect.annotateLogs({ scope })
        ),
    });
  })
);
