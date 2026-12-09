import { Schema } from "effect";

const Count = Schema.NullOr(Schema.NonNegativeInt);

export const Overview = Schema.Struct({
  workspaces: Count,
  users: Count,
  milestones: Count,
});

export const Workspace = Schema.Struct({
  id: Schema.String.pipe(Schema.pattern(/^[a-f0-9]{16}$/)),
  members: Count,
  providers: Count,
  active: Count,
  channels: Count,
  repositories: Count,
  messages: Count,
  externalEvents: Count,
  inboxCreated: Count,
  inboxMarkedDone: Count,
  notifications: Count,
});

export type Overview = typeof Overview.Type;
export type Workspace = typeof Workspace.Type;

export const WORKSPACE_PAGE_SIZE = 8;
export const WINDOW_DAYS = 7;

export const utcWindow = (now: Date) => {
  const end = new Date(now);
  end.setUTCHours(0, 0, 0, 0);
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - WINDOW_DAYS);
  return { start, end };
};

export interface StaffMetrics {
  readonly next?: string;
  readonly overview: Overview;
  readonly window: ReturnType<typeof utcWindow>;
  readonly workspaces: readonly Workspace[];
}
