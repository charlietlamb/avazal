import { HttpApiEndpoint, HttpApiError, HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";

const Count = Schema.NullOr(Schema.NonNegativeInt);
const Instant = Schema.NullOr(Schema.Date);

export const StaffSource = Schema.Literal("slack", "github_app");
export type StaffSource = typeof StaffSource.Type;

export const StaffAccount = Schema.Literal(
  "slack",
  "github",
  "linear",
  "email"
);
export type StaffAccount = typeof StaffAccount.Type;

export const StaffDay = Schema.Struct({
  slack: Schema.NonNegativeInt,
  github: Schema.NonNegativeInt,
});
export type StaffDay = typeof StaffDay.Type;

export const StaffPlace = Schema.Struct({
  kind: StaffSource,
  name: Schema.String,
  events: Schema.NonNegativeInt,
});
export type StaffPlace = typeof StaffPlace.Type;

export const StaffMember = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  email: Schema.String,
  image: Schema.NullOr(Schema.String),
  role: Schema.String,
  joinedAt: Schema.Date,
  accounts: Schema.Array(StaffAccount),
  events: Count,
  activeDays: Count,
  lastActiveAt: Instant,
  days: Schema.NullOr(Schema.Array(StaffDay)),
  inboxCreated: Count,
  inboxMarkedDone: Count,
  notifications: Count,
});
export type StaffMember = typeof StaffMember.Type;

export const StaffOrganization = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  logo: Schema.NullOr(Schema.String),
  createdAt: Schema.Date,
  members: Count,
  sources: Schema.NullOr(Schema.Array(StaffSource)),
  channels: Count,
  repositories: Count,
  messages: Count,
  milestones: Count,
  lastActiveAt: Instant,
  days: Schema.NullOr(Schema.Array(StaffDay)),
  places: Schema.NullOr(Schema.Array(StaffPlace)),
  inboxCreated: Count,
  inboxMarkedDone: Count,
  notifications: Count,
  people: Schema.Array(StaffMember),
});
export type StaffOrganization = typeof StaffOrganization.Type;

export const StaffUsage = Schema.Struct({
  start: Schema.Date,
  end: Schema.Date,
  organizations: Schema.Array(StaffOrganization),
});
export type StaffUsage = typeof StaffUsage.Type;

export const WINDOW_DAYS = 7;

export const utcWindow = (now: Date) => {
  const end = new Date(now);
  end.setUTCHours(0, 0, 0, 0);
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - WINDOW_DAYS);
  return { start, end };
};

const STAFF_EMAIL = /^[^\s@]+@avazal\.com$/i;

export const isStaff = (user: {
  readonly email: string;
  readonly emailVerified: boolean;
}) => user.emailVerified && STAFF_EMAIL.test(user.email);

export class StaffApi extends HttpApiGroup.make("staff").add(
  HttpApiEndpoint.get("usage", "/v1/staff/usage")
    .addSuccess(StaffUsage)
    .addError(HttpApiError.Unauthorized)
    .addError(HttpApiError.Forbidden)
) {}
