import {
  appShown,
  type FeatureSwitches,
} from "@/workspace-features/use-workspace-features";

export type RailSpace = "chat" | "calendar" | "mail" | "files" | "agents";

export type RailPath = "/chat" | "/calendar" | "/" | "/files" | "/agents";

export type RailTile = RailSpace | "notifications";

export interface RailSpaceLink<Id extends RailTile = RailSpace> {
  readonly id: Id;
  readonly label: string;
  readonly to: RailPath;
}

const HOME: RailSpaceLink = { id: "chat", label: "Home", to: "/chat" };

const APPS: readonly RailSpaceLink[] = [
  { id: "mail", label: "Email", to: "/" },
  { id: "calendar", label: "Calendar", to: "/calendar" },
  { id: "files", label: "Files", to: "/files" },
  { id: "agents", label: "Agents", to: "/agents" },
];

export const RAIL_SPACES: readonly RailSpaceLink[] = [HOME, ...APPS];

export const RAIL_TILES: readonly RailSpaceLink<RailTile>[] = [
  HOME,
  { id: "notifications", label: "Notifications", to: "/chat" },
  ...APPS,
];

export const shownTiles = (features: FeatureSwitches) =>
  RAIL_TILES.filter((tile) => appShown(features, tile.id));

export const spaceShortcutOf = (tile: RailTile) => `go.${tile}` as const;

export const spaceOrderOf = (features: FeatureSwitches) =>
  shownTiles(features).map(({ id }) => spaceShortcutOf(id));

export const tileAttention = (
  unread: RailUnread,
  tile: RailTile
): RailAttention => {
  const chat = unread.chat ?? NO_ATTENTION;
  switch (tile) {
    case "notifications":
      return chat;
    case "chat":
      return { count: 0, unread: chat.unread };
    default:
      return unread[tile] ?? NO_ATTENTION;
  }
};

export interface RailAttention {
  readonly count: number;
  readonly unread: boolean;
}

const NO_ATTENTION: RailAttention = { count: 0, unread: false };

export const railCount = (count: number): RailAttention => ({
  count,
  unread: count > 0,
});

export type RailUnread = Partial<Readonly<Record<RailSpace, RailAttention>>>;
