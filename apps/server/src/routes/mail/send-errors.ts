import type {
  AuthRevoked,
  RateLimited as ProviderRateLimited,
  Transient,
} from "@avazal/google-sync/errors";
import type { ProviderUnavailable } from "@avazal/mail/errors";
import {
  RateLimited,
  ReconnectRequired,
  ServerUnreachable,
} from "@avazal/schema/errors";
import { Duration, Effect } from "effect";

export const gmailUnreachable = (_: Transient | ProviderUnavailable) =>
  Effect.fail(
    new ServerUnreachable({ message: "Gmail is not reachable right now" })
  );

export const dependencyUnreachable = (_: Transient) =>
  Effect.fail(
    new ServerUnreachable({
      message: "A service Avazal relies on is not responding",
    })
  );

export const gmailRevoked = (_: AuthRevoked) =>
  Effect.fail(new ReconnectRequired());

export const gmailRateLimited = ({ retryAfter }: ProviderRateLimited) =>
  Effect.fail(
    new RateLimited({
      retryAfterSeconds: Math.ceil(Duration.toSeconds(retryAfter)),
    })
  );
