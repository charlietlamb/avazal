export type RailSpace = "chat" | "calendar" | "mail" | "files" | "agents";

export type RailPath = "/chat" | "/calendar" | "/" | "/files" | "/agents";

export interface RailSpaceLink {
  readonly id: RailSpace;
  readonly label: string;
  readonly to: RailPath;
}

export const RAIL_SPACES: readonly RailSpaceLink[] = [
  { id: "chat", label: "Home", to: "/chat" },
  { id: "mail", label: "Email", to: "/" },
  { id: "calendar", label: "Calendar", to: "/calendar" },
  { id: "files", label: "Files", to: "/files" },
  { id: "agents", label: "Agents", to: "/agents" },
];

export interface RailAttention {
  readonly count: number;
  readonly unread: boolean;
}

export const NO_ATTENTION: RailAttention = { count: 0, unread: false };

export const railCount = (count: number): RailAttention => ({
  count,
  unread: count > 0,
});

export type RailUnread = Partial<Readonly<Record<RailSpace, RailAttention>>>;
