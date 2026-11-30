export type ChannelKind = "public" | "private";
export type ChannelSharing = "internal" | "shared" | "pending";

export interface RedTeamPerson {
  readonly guest: boolean;
  readonly handle: string;
  readonly team: "home" | "partner";
}

export interface RedTeamChannel {
  readonly kind: ChannelKind;
  readonly members: readonly string[];
  readonly name: string;
  readonly sharing: ChannelSharing;
}

export const PEOPLE: readonly RedTeamPerson[] = [
  { handle: "owner", team: "home", guest: false },
  { handle: "admin", team: "home", guest: false },
  { handle: "teammate", team: "home", guest: false },
  { handle: "newcomer", team: "home", guest: false },
  { handle: "guest", team: "home", guest: true },
  { handle: "partner", team: "partner", guest: false },
];

export const CHANNELS: readonly RedTeamChannel[] = [
  {
    name: "general",
    kind: "public",
    sharing: "internal",
    members: ["owner", "admin", "teammate", "newcomer"],
  },
  {
    name: "eng",
    kind: "public",
    sharing: "internal",
    members: ["owner", "teammate", "newcomer"],
  },
  {
    name: "triage",
    kind: "private",
    sharing: "internal",
    members: ["owner", "teammate"],
  },
  {
    name: "leadership",
    kind: "private",
    sharing: "internal",
    members: ["owner", "admin"],
  },
  {
    name: "support-acme",
    kind: "public",
    sharing: "shared",
    members: ["owner", "teammate", "partner"],
  },
  {
    name: "pending-partner",
    kind: "private",
    sharing: "pending",
    members: ["owner", "teammate"],
  },
  {
    name: "with-guest",
    kind: "public",
    sharing: "internal",
    members: ["owner", "teammate", "guest"],
  },
];

export const channel = (name: string) => {
  const found = CHANNELS.find((entry) => entry.name === name);
  if (found === undefined) {
    throw new Error(`no red-team channel ${name}`);
  }
  return found;
};
