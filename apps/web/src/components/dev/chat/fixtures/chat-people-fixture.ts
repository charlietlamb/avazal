import type { ChatBoard } from "@avazal/fixtures/chat-board-builders";
import type { MemberProfile } from "@avazal/schema/chat/api/read";
import type { Conversation, Member, Presence } from "@avazal/schema/chat/chat";
import type { ExternalId } from "@avazal/schema/chat/ids";
import type { DirectoryBackend } from "@/chat/directory/directory-backend";
import {
  fixtureConversation,
  fixtureMembers,
} from "@/components/dev/chat/fixtures/chat-fixture-board";
import { CHAT_FIXTURE_NOW } from "@/components/dev/chat/fixtures/chat-fixtures";

const HOUR_MS = 3_600_000;

const PROFILE_EXTRAS: Readonly<Record<string, Partial<Member>>> = {
  U0CHARLIE: {
    displayName: "Charlie",
    pronouns: "he/him",
    timeZone: "Europe/London",
    fields: [{ label: "Phone", value: "+44 7700 900123" }],
  },
  U0MAYA: {
    pronouns: "she/her",
    timeZone: "America/Los_Angeles",
    status: {
      emoji: ":calendar:",
      text: "In design reviews",
      expiresAt: new Date(CHAT_FIXTURE_NOW.getTime() + 4 * HOUR_MS),
    },
    fields: [{ label: "Phone", value: "+1 415 555 0142" }],
  },
  U0PRIYA: { guest: true },
};

const enrich = (member: Member): Member => ({
  ...member,
  ...PROFILE_EXTRAS[member.externalId],
});

type MyState = Pick<Presence, "dndUntil" | "state">;

export const peopleFixture = (board: ChatBoard) => {
  const members = fixtureMembers(board).map(enrich);
  const state = {
    me: members.find((member) => member.externalId === board.me),
    presence: { state: "active", dndUntil: null } as MyState,
  };
  const memberById = (memberId: ExternalId) =>
    memberId === board.me
      ? state.me
      : members.find((member) => member.externalId === memberId);
  const profileOf = (memberId: ExternalId): MemberProfile => {
    const member = memberById(memberId) ?? members[0];
    if (member === undefined) {
      throw new Error("The board has no members");
    }
    const presence =
      memberId === board.me
        ? state.presence
        : board.presence.find((entry) => entry.memberId === memberId);
    return {
      member,
      presence:
        presence === undefined
          ? null
          : {
              memberId,
              state: presence.state,
              source: "provider",
              inCall: false,
              dndUntil: "dndUntil" in presence ? presence.dndUntil : null,
              checkedAt: new Date(CHAT_FIXTURE_NOW.getTime() - 60_000),
            },
    };
  };
  const updateMe = (patch: Partial<Member>) => {
    if (state.me !== undefined) {
      state.me = { ...state.me, ...patch };
    }
    return Promise.resolve(profileOf(board.me));
  };
  const directOf = (memberIds: readonly ExternalId[]): Conversation | null => {
    const wanted = new Set([...memberIds, board.me]);
    const entry = board.conversations.find((candidate) =>
      memberIds.length === 1
        ? candidate.fields.dmMemberId === memberIds[0]
        : candidate.fields.kind === "group" &&
          candidate.memberIds.length === wanted.size &&
          candidate.memberIds.every((id) => wanted.has(id))
    );
    return entry === undefined ? null : fixtureConversation(entry);
  };
  const people: Pick<
    DirectoryBackend,
    | "fetchProfile"
    | "setMyDnd"
    | "setMyPresence"
    | "setMyProfile"
    | "setMyStatus"
  > = {
    fetchProfile: (_workspaceId, memberId) =>
      Promise.resolve(profileOf(memberId)),
    setMyDnd: (_workspaceId, { until }) => {
      state.presence = { ...state.presence, dndUntil: until };
      return Promise.resolve(profileOf(board.me));
    },
    setMyPresence: (_workspaceId, { state: next }) => {
      state.presence = {
        ...state.presence,
        state: next === "away" ? "away" : "active",
      };
      return Promise.resolve(profileOf(board.me));
    },
    setMyProfile: (_workspaceId, body) => updateMe(body),
    setMyStatus: (_workspaceId, status) =>
      updateMe({ status: status.text === "" ? null : status }),
  };
  return {
    directOf,
    members: members.map((member) =>
      member.externalId === board.me ? (state.me ?? member) : member
    ),
    people,
  };
};
