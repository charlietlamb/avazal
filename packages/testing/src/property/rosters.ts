import { FastCheck } from "effect";
import { userId } from "./slack";

export const HOME_TEAM = "T0HOMETEAM";
export const PARTNER_TEAM = "T0PARTNER1";

export interface RosterMember {
  readonly isGuest: boolean;
  readonly teamId: string;
  readonly userId: string;
}

export interface RosterPair {
  readonly members: readonly RosterMember[];
  readonly object: readonly RosterMember[];
  readonly posting: readonly RosterMember[];
}

export const rosterMember = FastCheck.record({
  userId,
  teamId: FastCheck.constantFrom(HOME_TEAM, HOME_TEAM, PARTNER_TEAM),
  isGuest: FastCheck.boolean(),
});

export const roster = ({ maxSize = 12 } = {}) =>
  FastCheck.uniqueArray(rosterMember, {
    selector: (member) => member.userId,
    minLength: 1,
    maxLength: maxSize,
  });

const within = (members: readonly RosterMember[]) =>
  FastCheck.subarray([...members]);

export const rosterPair = ({
  maxSize = 12,
} = {}): FastCheck.Arbitrary<RosterPair> =>
  roster({ maxSize }).chain((members) =>
    within(members).chain((object) =>
      FastCheck.oneof(within(object), within(members)).map((posting) => ({
        members,
        object,
        posting,
      }))
    )
  );

export const ChannelKinds = ["public", "private"] as const;
export const ChannelSharing = ["internal", "shared", "pending"] as const;

export const channelShape = FastCheck.record({
  kind: FastCheck.constantFrom(...ChannelKinds),
  sharing: FastCheck.constantFrom(...ChannelSharing),
});

export const isInternal = (members: readonly RosterMember[]) =>
  members.every((member) => member.teamId === HOME_TEAM && !member.isGuest);

export const coversRoster = (
  readers: readonly RosterMember[],
  viewers: readonly RosterMember[]
) => {
  const allowed = new Set(readers.map((member) => member.userId));
  return viewers.every((member) => allowed.has(member.userId));
};
