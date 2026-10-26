export type RailSpace = "chat" | "calendar" | "mail";

export type RailPath = "/chat" | "/calendar" | "/";

export interface RailSpaceLink {
  readonly id: RailSpace;
  readonly label: string;
  readonly to: RailPath;
}

export const RAIL_SPACES: readonly RailSpaceLink[] = [
  { id: "chat", label: "Chat", to: "/chat" },
  { id: "calendar", label: "Calendar", to: "/calendar" },
  { id: "mail", label: "Email", to: "/" },
];

export type RailUnread = Partial<Readonly<Record<RailSpace, number>>>;
