import { describe, expect, test } from "bun:test";
import { DateTime } from "effect";
import { peopleDirectory } from "../../src/api/services/people-directory";
import type { IdentityJoin } from "../../src/schema/people-list";
import type { Members } from "../../src/schema/settings";
import type { ActorSeen } from "../../src/store/actors-seen";

const members = {
  items: [
    {
      personId: "per_charlie",
      name: "Charlie Lamb",
      email: "charlie@example.com",
      role: "owner",
    },
  ],
} as unknown as Members;

const join = (actor: string, personId: string, applied = true) =>
  ({
    actor,
    personId,
    tier: "verified",
    confidence: 1,
    applied,
  }) as IdentityJoin;

const seen = (actor: string, day: number, name?: string): ActorSeen => ({
  actor,
  lastSeenAt: new Date(Date.UTC(2026, 11, day)),
  ...(name ? { name } : {}),
});

const directory = peopleDirectory(
  members,
  [
    join("github:user:charlietlamb", "per_charlie"),
    join("slack:user:T1:UCH", "per_charlie"),
    join("slack:user:T1:UJB", "per_charlie", false),
  ],
  [
    seen("github:user:charlietlamb", 5),
    seen("slack:user:T1:UCH", 6, "Charlie"),
    seen("slack:user:T1:UJB", 4, "Jim Bob"),
    seen("github:bot:usehoplite[bot]", 6),
    seen("avazal:user:abc", 6),
  ]
);

describe("people directory", () => {
  test("names a member from their membership, with every applied account and the latest sighting", () => {
    const [charlie] = directory.items;
    expect(charlie).toEqual({
      personId: "per_charlie" as never,
      name: "Charlie Lamb",
      email: "charlie@example.com",
      member: true,
      team: true,
      image: "https://github.com/charlietlamb.png?size=64",
      lastSeenAt: DateTime.unsafeMake(Date.UTC(2026, 11, 6)),
      accounts: [
        {
          actor: "github:user:charlietlamb" as never,
          name: "charlietlamb",
          tier: "verified",
        },
        {
          actor: "slack:user:T1:UCH" as never,
          name: "Charlie",
          tier: "verified",
        },
      ],
    });
  });

  test("a linked person takes the real name and photo over a GitHub handle", () => {
    const owen = { ...seen("slack:user:T1:UOW", 6, "Owen"), image: "owen.png" };
    const [person] = peopleDirectory(
      { items: [] } as unknown as Members,
      [
        join("github:user:og2701", "per_owen"),
        join("slack:user:T1:UOW", "per_owen"),
      ],
      [seen("github:user:og2701", 5, "og2701"), owen]
    ).items;
    expect([person?.name, person?.image, person?.accounts.length]).toEqual([
      "Owen",
      "owen.png",
      2,
    ]);
  });

  test("carries the newest event across every linked account", () => {
    const latest = (actor: string, day: number, title: string) => ({
      ...seen(actor, day),
      latest: {
        id: `evt_${title}`,
        type: "github.pull_request.opened",
        title,
        occurredAt: new Date(Date.UTC(2026, 11, day)),
      },
    });
    const [person] = peopleDirectory(
      { items: [] } as unknown as Members,
      [
        join("github:user:og2701", "per_owen"),
        join("slack:user:T1:UOW", "per_owen"),
      ],
      [
        latest("github:user:og2701", 5, "older"),
        latest("slack:user:T1:UOW", 7, "newer"),
      ]
    ).items;
    expect(person?.latest?.title).toBe("newer");
    expect(person?.latest?.occurredAt).toEqual(
      DateTime.unsafeMake(Date.UTC(2026, 11, 7))
    );
  });

  test("GitHub's ghost and agent users like Capy are not people", () => {
    const { items } = peopleDirectory(
      { items: [] } as unknown as Members,
      [],
      [
        seen("github:user:ghost", 5),
        seen("linear:user:L-CAPY", 5, "Capy"),
        seen("slack:user:T1:USLACKBOT", 5, "Slackbot"),
        seen("email:user:noreply@github.com", 5, "GitHub"),
        seen("linear:user:L-AY", 5, "Ayush"),
      ]
    );
    expect(items.map((person) => person.name)).toEqual(["Ayush"]);
  });

  test("lists an actor no person is linked to by its stated name, and leaves out bots and app users", () => {
    expect(directory.items.map((person) => person.name)).toEqual([
      "Charlie Lamb",
      "Jim Bob",
    ]);
    const [, jim] = directory.items;
    expect(jim?.personId).toBeUndefined();
    expect(jim?.member).toBe(false);
    expect(jim?.accounts).toEqual([
      { actor: "slack:user:T1:UJB" as never, name: "Jim Bob" },
    ]);
  });

  test("names a linked person with no stated name by a readable handle, never a Slack id or Linear uuid", () => {
    const named = (actors: readonly string[]) =>
      peopleDirectory(
        { items: [] } as unknown as Members,
        actors.map((actor) => join(actor, "per_owen")),
        actors.map((actor) => seen(actor, 6))
      ).items.map((person) => person.name);
    expect(named(["slack:user:T1:U0AV9PNNMS7", "github:user:og2701"])).toEqual([
      "og2701",
    ]);
    expect(
      named([
        "linear:user:31294a88-2831-4f8c-b4f1-1f6d9bd03745",
        "slack:user:T1:U0AV9PNNMS7",
      ])
    ).toEqual(["Unknown"]);
  });
});
