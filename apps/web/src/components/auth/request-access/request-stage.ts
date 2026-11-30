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

const decodeVia = Schema.decodeUnknownOption(UserId);
const decodeFrom = Schema.decodeUnknownOption(Schema.NonEmptyTrimmedString);

export const referralOf = (search: string): Referral => {
  const params = new URLSearchParams(search);
  return {
    referrerUserId: Option.getOrUndefined(decodeVia(params.get("via"))),
    sourceObjectId: Option.getOrUndefined(decodeFrom(params.get("from"))),
  };
};
