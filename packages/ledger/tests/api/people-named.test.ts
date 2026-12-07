import { describe, expect, test } from "bun:test";
import { peopleDirectory } from "../../src/api/services/people-directory";
import { peopleNamed } from "../../src/api/services/people-named";
import type { IdentityJoin } from "../../src/schema/people-list";
import type { Members } from "../../src/schema/settings";
import type { ActorSeen } from "../../src/store/actors-seen";

const members = {
  items: [
    {
      personId: "per_jim",
      name: "Jim Halpert",
      email: "jim@example.com",
      role: "member",
    },
    {
      personId: "per_jimmy",
      name: "Jimmy Page",
      email: "jimmy@example.com",
      role: "member",
    },
    {
      personId: "per_ghost",
      name: "Ghost Member",
      email: "ghost@example.com",
      role: "member",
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

const seen = (actor: string, name?: string): ActorSeen => ({
  actor,
  lastSeenAt: new Date(Date.UTC(2026, 11, 1)),
  ...(name ? { name } : {}),
});

const directory = peopleDirectory(
  members,
  [
    join("slack:user:T1:UJIM", "per_jim"),
    join("github:user:jpage", "per_jimmy"),
    join("slack:user:T1:UGHOST", "per_ghost", false),
  ],
  [
    seen("slack:user:T1:UJIM", "Jim"),
    seen("github:user:jpage"),
    seen("slack:user:T1:UJB", "Jim Bob"),
    seen("slack:bot:T1:BJIM", "Jim Bot"),
    seen("github:bot:jimbot[bot]"),
    ...Array.from({ length: 6 }, (_, n) =>
      seen(`slack:user:T1:UK${n}`, `Kim ${n}`)
    ),
  ]
);

const find = (name: string) => peopleNamed(directory, name);

describe("people_find by name", () => {
  test("an ambiguous name returns every matching person and account as candidates, never exact", () => {
    const { match, people } = find("jim");
    expect(match).toBe("candidates");
    expect(people.map((person) => person.name)).toEqual([
      "Jim Bob",
      "Jim Halpert",
      "Jimmy Page",
    ]);
    expect(people[1]).toMatchObject({
      personId: "per_jim",
      email: "jim@example.com",
      member: true,
      accounts: [{ actor: "slack:user:T1:UJIM", name: "Jim" }],
    });
    expect(people[0]).not.toHaveProperty("personId");
    expect(people.some((person) => "image" in person)).toBe(false);
  });

  test("every word must match, in any case or Unicode form", () => {
    expect(find("  HALPERT jim ").people.map(({ name }) => name)).toEqual([
      "Jim Halpert",
    ]);
    expect(find("ｊｉｍ halpert").people).toHaveLength(1);
    expect(find("jpage").people.map(({ name }) => name)).toEqual([
      "Jimmy Page",
    ]);
  });

  test("accents fold on both sides", () => {
    const accented = peopleDirectory(
      { items: [] } as unknown as Members,
      [],
      [
        seen("slack:user:T1:U1", "Seán O'Brien"),
        seen("slack:user:T1:U2", "Zoë"),
      ]
    );
    const names = (query: string) =>
      peopleNamed(accented, query).people.map(({ name }) => name);
    expect(names("sean")).toEqual(["Seán O'Brien"]);
    expect(names("SÉAN")).toEqual(["Seán O'Brien"]);
    expect(names("zoe")).toEqual(["Zoë"]);
    expect(names("zoë")).toEqual(["Zoë"]);
    expect(names("%")).toEqual([]);
    expect(names("́")).toEqual([]);
    expect(names("̈ ゙")).toEqual([]);
  });

  test("an exact full name is ranked first but stays a candidate", () => {
    expect(find("jim bob")).toMatchObject({
      match: "candidates",
      people: [{ name: "Jim Bob" }],
    });
  });

  test("only a member's exact email is an exact match", () => {
    expect(find("JIM@example.com")).toMatchObject({
      match: "exact",
      people: [{ personId: "per_jim", name: "Jim Halpert" }],
    });
    expect(find("example.com").match).toBe("candidates");
  });

  test("an email two members share is never exact", () => {
    const shared = peopleDirectory(
      {
        items: [
          { personId: "per_a", name: "Ana", email: "team@example.com" },
          { personId: "per_b", name: "Bo", email: "team@example.com" },
        ],
      } as unknown as Members,
      [join("slack:user:T1:UA", "per_a"), join("slack:user:T1:UB", "per_b")],
      []
    );
    expect(peopleNamed(shared, "team@example.com")).toMatchObject({
      match: "candidates",
      people: [{ name: "Ana" }, { name: "Bo" }],
    });
  });

  test("matches an account's handle, never the provider or kind in its key", () => {
    expect(find("slack").people).toEqual([]);
    expect(find("user").people).toEqual([]);
  });

  test("bots and people without an applied join are never returned", () => {
    expect(find("jim bo").people.map(({ name }) => name)).toEqual(["Jim Bob"]);
    expect(find("jimbot").people).toEqual([]);
    expect(find("ghost").people).toEqual([]);
  });

  test("caps the candidates at five", () => {
    expect(find("kim").people).toHaveLength(5);
    expect(find("nobody").people).toEqual([]);
  });
});
