import { describe, expect, test } from "bun:test";
import { peopleDirectory } from "../../src/api/services/people-directory";
import {
  githubTeammate,
  slackTeammate,
} from "../../src/identity/match/contacts/team-account";
import type { IdentityJoin } from "../../src/schema/people-list";
import type { Members } from "../../src/schema/settings";
import type { ActorSeen } from "../../src/store/actors-seen";

const ORG = { account: "autumn", accountType: "Organization" };
const USER = { account: "charlietlamb", accountType: "User" };

describe("team accounts", () => {
  test("a full Slack member is a teammate; a guest or a Slack Connect user from another team is not", () => {
    expect(slackTeammate("T1", { homeTeam: "T1", guest: false })).toBe(true);
    expect(slackTeammate("T1", { homeTeam: "T1", guest: true })).toBe(false);
    expect(slackTeammate("T1", { homeTeam: "T9", guest: false })).toBe(false);
    expect(slackTeammate("T1", { guest: false })).toBe(false);
  });

  test("a GitHub org member is a teammate whatever the login's case; an outside contributor is not", () => {
    const members = new Set(["owen", "ayush"]);
    expect(githubTeammate("Owen", ORG, members)).toBe(true);
    expect(githubTeammate("drive-by", ORG, members)).toBe(false);
    expect(githubTeammate("CharlieTLamb", USER, members)).toBe(true);
    expect(githubTeammate("owen", USER, members)).toBe(false);
  });
});

const join = (actor: string, personId: string) =>
  ({
    actor,
    personId,
    tier: "verified",
    confidence: 1,
    applied: true,
  }) as IdentityJoin;

const seen = (actor: string, name: string, team?: boolean): ActorSeen => ({
  actor,
  name,
  lastSeenAt: new Date(Date.UTC(2026, 11, 7)),
  ...(team ? { team } : {}),
});

describe("people directory team", () => {
  const members = {
    items: [{ personId: "per_charlie", name: "Charlie Lamb", role: "owner" }],
  } as unknown as Members;
  const { items } = peopleDirectory(
    members,
    [
      join("github:user:charlietlamb", "per_charlie"),
      join("github:user:owen", "per_owen"),
      join("slack:user:T1:UOW", "per_owen"),
    ],
    [
      seen("github:user:charlietlamb", "charlietlamb"),
      seen("github:user:owen", "owen"),
      seen("slack:user:T1:UOW", "Owen", true),
      seen("slack:user:T1:UGUEST", "Gina Guest"),
      seen("github:user:drive-by", "drive-by"),
      seen("linear:user:L-TANVIR", "Tanvir Ahmed", true),
    ]
  );
  const teamOf = (name: string) =>
    items.find((person) => person.name === name)?.team;

  test("an Avazal member is team, and so is anyone with one team account", () => {
    expect(teamOf("Charlie Lamb")).toBe(true);
    expect(teamOf("Owen")).toBe(true);
    expect(teamOf("Tanvir Ahmed")).toBe(true);
    expect(items.find((person) => person.name === "Owen")?.member).toBe(false);
  });

  test("guests and outside contributors stay outside", () => {
    expect(teamOf("Gina Guest")).toBe(false);
    expect(teamOf("drive-by")).toBe(false);
  });
});
