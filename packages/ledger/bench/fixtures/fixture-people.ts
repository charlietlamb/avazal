import { FIXTURE_ORG_COUNT, orgId } from "./fixture-event";

const names = [
  "Alex Chen",
  "Sam Rivera",
  "Priya Shah",
  "Noor Hassan",
  "Jordan Kim",
  "Kira Wilson",
  "Avery Singh",
  "Drew Walker",
  "Alex Chen",
  "Taylor Park",
] as const;

export const FIXTURE_PEOPLE_PER_ORG = names.length;
export const FIXTURE_AMBIGUOUS_NAME = names[0];
export const slackTeam = (org: number) =>
  `T${(org + 1000).toString(36).toUpperCase()}`;
export const githubActor = (org: number, person: number) =>
  `github:user:${(org + 100) * 100 + person}`;
export const slackActor = (org: number, person: number) =>
  `slack:user:${slackTeam(org)}:U${(1000 + person).toString(36).toUpperCase()}`;
export const personName = (person: number) => names[person % names.length];

export interface FixturePerson {
  readonly actorKeys: readonly [github: string, slack: string];
  readonly displayName: string;
  readonly orgId: string;
  readonly personId: string;
}

export const makePeople = (): readonly FixturePerson[] =>
  Array.from({ length: FIXTURE_ORG_COUNT }, (_, org) =>
    names.map((displayName, person) => ({
      orgId: orgId(org),
      personId: `per_${(org * names.length + person).toString(36).padStart(26, "0")}`,
      displayName,
      actorKeys: [githubActor(org, person), slackActor(org, person)] as const,
    }))
  ).flat();
