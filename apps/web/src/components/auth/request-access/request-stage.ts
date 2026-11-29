import type {
  AccessRequest,
  AccessRequestInput,
} from "@avazal/schema/access/requests";
import { UserId } from "@avazal/schema/principal";
import { DateTime, Duration, Option, Schema } from "effect";

export type RequestStage = "form" | "sent" | "notYet" | "approved";

const NOT_YET_AFTER = Duration.days(1);

export const requestStage = (
  request: AccessRequest | null,
  now: DateTime.Utc
): RequestStage => {
  if (request === null) {
    return "form";
  }
  if (request.status === "approved") {
    return "approved";
  }
  return DateTime.distanceDuration(request.createdAt, now).pipe(
    Duration.greaterThanOrEqualTo(NOT_YET_AFTER)
  )
    ? "notYet"
    : "sent";
};

type Referral = Pick<AccessRequestInput, "referrerUserId" | "sourceObjectId">;

const ReferralSearch = Schema.Struct({
  via: Schema.optional(UserId),
  from: Schema.optional(Schema.NonEmptyTrimmedString),
});

const decodeReferral = Schema.decodeUnknownOption(ReferralSearch);

export const referralOf = (search: string): Referral =>
  decodeReferral(Object.fromEntries(new URLSearchParams(search))).pipe(
    Option.map(({ via, from }) => ({
      referrerUserId: via,
      sourceObjectId: from,
    })),
    Option.getOrElse(() => ({}))
  );
