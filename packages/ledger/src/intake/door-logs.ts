import { Effect } from "effect";
import type { DoorResult } from "./delivery";

export const logDropped = (
  reason: string,
  details: Record<string, unknown> = {}
) =>
  Effect.logInfo("Delivery dropped").pipe(
    Effect.annotateLogs({ reason, ...details })
  );

export const logResult = (result: DoorResult) =>
  result._tag === "dropped" ? logDropped(result.reason) : Effect.void;

export const logRefused = (error: {
  readonly _tag: string;
  readonly reason?: unknown;
}) =>
  Effect.logWarning("Delivery refused").pipe(
    Effect.annotateLogs({
      reason:
        typeof error.reason === "string"
          ? `${error._tag}: ${error.reason}`
          : error._tag,
    })
  );
