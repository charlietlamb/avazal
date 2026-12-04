import { hex, uuid } from "./hard-sample";
import { HOT_ORG, worldOf } from "./hard-world";

const hotNames = [
  "Charlie Lamb",
  "Priya Shah",
  "Alex Chen",
  "Alex Chen",
  "Noor Hassan",
  "Sam Rivera",
  "Jordan Kim",
  "Kira Wilson",
] as const;
const otherNames = [
  "Avery Singh",
  "Drew Walker",
  "Taylor Park",
  "Mina Okafor",
  "Luca Bianchi",
  "Hana Sato",
  "Omar Haddad",
  "Ines Duarte",
  "Tomas Novak",
  "Zoe Mitchell",
  "Ravi Menon",
  "Elif Kaya",
] as const;

export interface Person {
  readonly email: string;
  readonly github: string;
  readonly githubLinked: boolean;
  readonly index: number;
  readonly linear: string;
  readonly name: string;
  readonly org: number;
  readonly personId: string;
  readonly slack: string;
  readonly user: string;
  readonly verified: boolean;
}

const namesOf = (org: number): readonly string[] =>
  org === HOT_ORG
    ? hotNames
    : Array.from(
        { length: 6 },
        (_, index) => otherNames[(org * 5 + index) % otherNames.length] as string
      );

const personAt = (org: number, names: readonly string[], index: number) => {
  const name = names[index] as string;
  const [first = "", last = ""] = name.toLowerCase().split(" ");
  const repeated = names.slice(0, index).includes(name);
  const verified = index < (org === HOT_ORG ? 5 : 4);
  const seed = org * 10 + index;
  return {
    org,
    index,
    name,
    verified,
    user: first,
    personId: `per_hard_${seed}`,
    email: `${repeated ? `${first.charAt(0)}${last}` : `${first}.${last}`}@${worldOf(org).domain}`,
    slack: `slack:user:${worldOf(org).slackTeam}:U${(seed + 7000).toString(36).toUpperCase()}`,
    github: `github:user:${900_000 + seed}`,
    githubLinked: verified && !(org === HOT_ORG && index === 3),
    linear: `linear:user:${uuid(`linear-${seed}`)}`,
  } satisfies Person;
};

const rosters = new Map<number, readonly Person[]>();

export const rosterOf = (org: number): readonly Person[] => {
  const cached = rosters.get(org);
  if (cached) {
    return cached;
  }
  const names = namesOf(org);
  const roster = names.map((_, index) => personAt(org, names, index));
  rosters.set(org, roster);
  return roster;
};

export interface Identity {
  readonly actor: string;
  readonly email: string;
}

export interface SlackAuthor {
  readonly actor: string;
  readonly displayName: string;
}

export const linearOf = ({ linear, email }: Person): Identity => ({
  actor: linear,
  email,
});

export const slackOf = ({ slack, name }: Person): SlackAuthor => ({
  actor: slack,
  displayName: name,
});

export const guestSlack = (): SlackAuthor => ({
  actor: `slack:user:${worldOf(HOT_ORG).slackTeam}:U0GUEST`,
  displayName: "Priya Shah",
});

export const vendorLinear: Identity = {
  actor: `linear:user:${uuid("vendor-support")}`,
  email: "triage@vendorsupport.example",
};

export interface GitIdentity {
  readonly actor: string;
  readonly email: string;
  readonly name: string;
  readonly personId: string | null;
}

const gitIdentity = (
  name: string,
  email: string,
  personId: string | null
): GitIdentity => ({
  actor: `git:author:${hex(`${name}<${email}>`, 12)}`,
  name,
  email,
  personId,
});

export const gitIdentities = (): readonly GitIdentity[] => {
  const [, , alex, , , sam, jordan, kira] = rosterOf(HOT_ORG) as [
    Person,
    Person,
    Person,
    Person,
    Person,
    Person,
    Person,
    Person,
  ];
  return [
    gitIdentity(alex.name, alex.email, alex.personId),
    gitIdentity("J Kim", jordan.email, null),
    gitIdentity(sam.name, kira.email, sam.personId),
  ];
};
