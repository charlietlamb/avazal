export type RailSpace = "chat" | "calendar" | "mail" | "files";

export type RailPath = "/chat" | "/calendar" | "/" | "/files";

export interface RailSpaceLink {
  readonly id: RailSpace;
  readonly label: string;
  readonly to: RailPath;
}

export const RAIL_SPACES: readonly RailSpaceLink[] = [
  { id: "chat", label: "Chat", to: "/chat" },
  { id: "calendar", label: "Calendar", to: "/calendar" },
  { id: "mail", label: "Email", to: "/" },
  { id: "files", label: "Files", to: "/files" },
];

export type RailUnread = Partial<Readonly<Record<RailSpace, number>>>;
