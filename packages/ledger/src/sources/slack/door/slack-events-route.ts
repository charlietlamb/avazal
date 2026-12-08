import { HttpServerResponse } from "@effect/platform";
import { Effect } from "effect";
import { doorRefusals } from "../../../intake/door-route";
import { SlackDoor } from "./slack-door";

export const slackEventsRoute = Effect.flatMap(SlackDoor, (door) =>
  Effect.flatMap(door.read, door.events)
).pipe(
  Effect.map((reply) =>
    reply._tag === "challenge"
      ? HttpServerResponse.unsafeJson({ challenge: reply.challenge })
      : HttpServerResponse.unsafeJson({}, { status: 202 })
  ),
  Effect.catchTags(doorRefusals)
);
