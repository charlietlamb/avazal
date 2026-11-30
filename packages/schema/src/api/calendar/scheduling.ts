import { HttpApiEndpoint, HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import {
  ConfirmRequest,
  Meeting,
  MeetingUnavailable,
} from "../../calendar/invites";
import {
  SchedulingPreferences,
  SlotRequest,
  Suggestion,
  TimeZone,
} from "../../calendar/scheduling";
import { Authentication } from "../authentication";

export class SchedulingApi extends HttpApiGroup.make("scheduling")
  .add(
    HttpApiEndpoint.get("preferences", "/v1/scheduling/preferences")
      .setUrlParams(Schema.Struct({ timeZone: Schema.optional(TimeZone) }))
      .addSuccess(SchedulingPreferences)
  )
  .add(
    HttpApiEndpoint.put("updatePreferences", "/v1/scheduling/preferences")
      .setPayload(SchedulingPreferences)
      .addSuccess(SchedulingPreferences)
  )
  .add(
    HttpApiEndpoint.put(
      "rememberTimeZone",
      "/v1/scheduling/time-zone"
    ).setPayload(Schema.Struct({ timeZone: TimeZone }))
  )
  .add(
    HttpApiEndpoint.post("suggest", "/v1/scheduling/suggest")
      .setPayload(SlotRequest)
      .addSuccess(Suggestion)
  )
  .add(
    HttpApiEndpoint.post("confirm", "/v1/scheduling/confirm")
      .setPayload(ConfirmRequest)
      .addSuccess(Meeting)
      .addError(MeetingUnavailable)
  )
  .add(
    HttpApiEndpoint.get("meeting", "/v1/scheduling/meeting")
      .setUrlParams(Schema.Struct({ draftId: Schema.String }))
      .addSuccess(Schema.NullOr(Meeting))
  )
  .middleware(Authentication) {}
