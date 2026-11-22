import { Data } from "effect";

export class LinearUnauthorized extends Data.TaggedError(
  "LinearUnauthorized"
) {}

export class LinearUnavailable extends Data.TaggedError("LinearUnavailable")<{
  readonly reason: string;
}> {}

export class LinearAlreadyConnected extends Data.TaggedError(
  "LinearAlreadyConnected"
) {}

export type LinearError = LinearUnauthorized | LinearUnavailable;
