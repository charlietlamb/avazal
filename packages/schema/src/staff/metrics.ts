import { HttpApiEndpoint, HttpApiError, HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";

const Count = Schema.NullOr(Schema.NonNegativeInt);

export const StaffOrganization = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  members: Count,
  providers: Count,
  active: Count,
  channels: Count,
  repositories: Count,
  messages: Count,
  milestones: Count,
  inboxCreated: Count,
  inboxMarkedDone: Count,
  notifications: Count,
});

export const StaffUsage = Schema.Struct({
  start: Schema.Date,
  end: Schema.Date,
  organizations: Schema.Array(StaffOrganization),
});

export type StaffOrganization = typeof StaffOrganization.Type;
export type StaffUsage = typeof StaffUsage.Type;
export type StaffMetric = Exclude<keyof StaffOrganization, "id" | "name">;

export const WINDOW_DAYS = 7;

export const utcWindow = (now: Date) => {
  const end = new Date(now);
  end.setUTCHours(0, 0, 0, 0);
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - WINDOW_DAYS);
  return { start, end };
};

export class StaffApi extends HttpApiGroup.make("staff").add(
  HttpApiEndpoint.get("usage", "/v1/staff/usage")
    .addSuccess(StaffUsage)
    .addError(HttpApiError.Unauthorized)
    .addError(HttpApiError.Forbidden)
) {}
