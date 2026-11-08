import type { MailAccountId } from "@avazal/schema/mail/events";
import { Context, type Effect, Schema } from "effect";
import type {
  Compliance,
  MetricDefinition,
  PostmasterStat,
} from "../domain/postmaster";

export class PostmasterForbidden extends Schema.TaggedError<PostmasterForbidden>()(
  "PostmasterForbidden",
  {}
) {}

export class PostmasterScopeMissing extends Schema.TaggedError<PostmasterScopeMissing>()(
  "PostmasterScopeMissing",
  {}
) {}

export class PostmasterUnavailable extends Schema.TaggedError<PostmasterUnavailable>()(
  "PostmasterUnavailable",
  { reason: Schema.String }
) {}

export class PostmasterReauth extends Schema.TaggedError<PostmasterReauth>()(
  "PostmasterReauth",
  {}
) {}

export type PostmasterError =
  | PostmasterForbidden
  | PostmasterScopeMissing
  | PostmasterUnavailable
  | PostmasterReauth;

export type VerificationState = "verified" | "unverified";

export interface PostmasterProviderShape {
  readonly compliance: (
    accountId: MailAccountId,
    domain: string
  ) => Effect.Effect<Compliance | undefined, PostmasterError>;
  readonly create: (
    accountId: MailAccountId,
    domain: string
  ) => Effect.Effect<VerificationState, PostmasterError>;
  readonly domain: (
    accountId: MailAccountId,
    domain: string
  ) => Effect.Effect<VerificationState | undefined, PostmasterError>;
  readonly stats: (
    accountId: MailAccountId,
    domain: string,
    request: {
      readonly dates: readonly string[];
      readonly metrics: readonly MetricDefinition[];
    }
  ) => Effect.Effect<readonly PostmasterStat[], PostmasterError>;
  readonly verificationToken: (
    accountId: MailAccountId,
    domain: string
  ) => Effect.Effect<string, PostmasterError>;
  readonly verify: (
    accountId: MailAccountId,
    domain: string
  ) => Effect.Effect<VerificationState, PostmasterError>;
}

export class PostmasterProvider extends Context.Tag(
  "@avazal/deliverability/PostmasterProvider"
)<PostmasterProvider, PostmasterProviderShape>() {}
