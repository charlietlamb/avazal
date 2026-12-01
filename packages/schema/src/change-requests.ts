import { Schema } from "effect";
import { PrefixedId } from "./ids/prefixed-id";

export const CHANGE_REQUEST_MIN_LENGTH = 10;
export const CHANGE_REQUEST_MAX_LENGTH = 4000;

export const ChangeRequestId = PrefixedId(
  "creq_",
  "ChangeRequestId",
  "Change request"
);
export type ChangeRequestId = typeof ChangeRequestId.Type;

export const StartChangeRequest = Schema.Struct({
  prompt: Schema.Trim.pipe(
    Schema.minLength(CHANGE_REQUEST_MIN_LENGTH),
    Schema.maxLength(CHANGE_REQUEST_MAX_LENGTH)
  ),
});
export type StartChangeRequest = typeof StartChangeRequest.Type;

export const ChangeRequestStarted = Schema.Struct({
  id: ChangeRequestId,
  sessionUrl: Schema.String,
});
export type ChangeRequestStarted = typeof ChangeRequestStarted.Type;

export const ChangeRequestAccess = Schema.Struct({
  available: Schema.Boolean,
});
export type ChangeRequestAccess = typeof ChangeRequestAccess.Type;
