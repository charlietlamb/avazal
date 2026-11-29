export type ChatAuthorKind = "teammate" | "external" | "guest" | "app";

export interface AuthorRow {
  readonly appExternalId: string | null;
  readonly authorExternalId: string | null;
  readonly homeOrg: string;
  readonly isGuest: boolean | null;
  readonly memberKind: string | null;
  readonly orgExternalId: string | null;
}

export const MACHINE_KINDS: readonly string[] = ["bot", "app", "system"];

export const authorKindOf = (row: AuthorRow): ChatAuthorKind => {
  if (
    row.appExternalId !== null ||
    row.authorExternalId === null ||
    MACHINE_KINDS.includes(row.memberKind ?? "")
  ) {
    return "app";
  }
  if (row.isGuest === true) {
    return "guest";
  }
  return row.orgExternalId !== null && row.orgExternalId !== row.homeOrg
    ? "external"
    : "teammate";
};

export type PlaceKind = "channel" | "private" | "group" | "dm" | "self";

export type SharedState = "none" | "external" | "pending";

export interface RosterMember {
  readonly id: string;
  readonly isGuest: boolean;
  readonly orgExternalId: string | null;
}

export interface Place {
  readonly conversationId: string;
  readonly kind: PlaceKind;
  readonly members: readonly RosterMember[];
  readonly shared: SharedState;
}

export interface Rosters {
  readonly homeOrg: string;
  readonly places: ReadonlyMap<string, Place>;
}

const OUTSIDERS: readonly string[] = ["guest", "external"];

const isForeign = (member: RosterMember, homeOrg: string) =>
  OUTSIDERS.includes(
    authorKindOf({
      appExternalId: null,
      authorExternalId: member.id,
      homeOrg,
      isGuest: member.isGuest,
      memberKind: null,
      orgExternalId: member.orgExternalId,
    })
  );

export const isShared = (place: Place, homeOrg: string) =>
  place.shared !== "none" ||
  place.members.some((member) => isForeign(member, homeOrg));

export const isOpenInternal = (place: Place, homeOrg: string) =>
  place.kind === "channel" && !isShared(place, homeOrg);

const holdsEveryMember = (read: Place, destination: Place) => {
  const readers = new Set(read.members.map(({ id }) => id));
  return (
    destination.members.length > 0 &&
    destination.members.every(({ id }) => readers.has(id))
  );
};

export const canSee = (read: Place, destination: Place, rosters: Rosters) => {
  const openToAll =
    isOpenInternal(read, rosters.homeOrg) &&
    !isShared(destination, rosters.homeOrg);
  return destination.kind === "channel"
    ? openToAll
    : openToAll || holdsEveryMember(read, destination);
};
