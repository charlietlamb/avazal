import { DateTime, Duration, Schema } from "effect";
import { Text } from "../../schema/text";

const ROTATION_OVERLAP = Duration.hours(24);

export const SigningSecret = Schema.Struct({
  value: Schema.Redacted(Text(200)),
  retiresAt: Schema.optional(Schema.DateTimeUtc),
});
export type SigningSecret = typeof SigningSecret.Type;

const isActive = (secret: SigningSecret, now: DateTime.Utc) =>
  secret.retiresAt === undefined || DateTime.lessThan(now, secret.retiresAt);

export const activeSecrets = (
  secrets: readonly SigningSecret[],
  now: DateTime.Utc
) => secrets.filter((secret) => isActive(secret, now));

export const rotateSecrets = (
  secrets: readonly SigningSecret[],
  fresh: SigningSecret["value"],
  now: DateTime.Utc
): readonly SigningSecret[] => [
  { value: fresh },
  ...activeSecrets(secrets, now)
    .filter((secret) => secret.retiresAt === undefined)
    .map((secret) => ({
      value: secret.value,
      retiresAt: DateTime.addDuration(now, ROTATION_OVERLAP),
    })),
];
