import { expect, test } from "bun:test";
import { orgId } from "../fixture-event";
import { makeHardSet } from "./hard-set";
import { devPhrases } from "./phrases-dev";
import { testPhrases } from "./phrases-test";

const longWord = /[a-z']{4,}/g;
const placeholder = /\{\w+\}/g;
const personIdPattern = /^per_[a-z0-9_-]+$/;
const set = makeHardSet();
const hot = orgId(0);
const verified = new Map(
  set.people.flatMap((person) =>
    person.verifiedEmails.map((email) => [email, person] as const)
  )
);
const personIds = new Set(set.people.map(({ personId }) => personId));

test("people carry unique ids, hard-linked actors and verified emails", () => {
  expect(personIds.size).toBe(set.people.length);
  expect(
    set.people.every(
      ({ personId }) => personIdPattern.test(personId) && personId.length <= 96
    )
  ).toBe(true);
  expect(set.people.some(({ actorKeys }) => actorKeys.length > 0)).toBe(true);
  expect(
    set.people.some(({ verifiedEmails }) => verifiedEmails.length === 0)
  ).toBe(true);
  const truth = new Map(set.actors.map((actor) => [actor.actor, actor]));
  for (const person of set.people) {
    for (const key of person.actorKeys) {
      expect(truth.get(key)?.personId ?? person.personId).toBe(person.personId);
    }
  }
});

test("every event actor has ground truth and truth only names known people", () => {
  const known = new Set(set.actors.map(({ actor }) => actor));
  const used = new Set(
    set.events.flatMap(({ input }) => (input.actor ? [input.actor] : []))
  );
  expect([...used].filter((actor) => !known.has(actor))).toEqual([]);
  expect(
    set.actors.every(
      ({ personId }) => personId === null || personIds.has(personId)
    )
  ).toBe(true);
});

test("two members of one org share a display name", () => {
  const names = set.people
    .filter(({ orgId: org }) => org === hot)
    .map(({ displayName }) => displayName);
  const shared = names.filter((name, index) => names.indexOf(name) !== index);
  expect(shared).toEqual(["Alex Chen"]);
});

test("an unmapped Slack actor reuses a member's display name", () => {
  const members = new Set(
    set.people
      .filter(({ orgId: org }) => org === hot)
      .map(({ displayName }) => displayName)
  );
  const guests = set.actors.filter(
    ({ actor, personId, hints }) =>
      actor.startsWith("slack:") &&
      personId === null &&
      members.has(hints.displayName ?? "")
  );
  expect(guests.length).toBeGreaterThan(0);
});

test("Linear actors with a provider-verified email equal to a member's verified email exist", () => {
  const matches = set.actors.filter(
    ({ actor, hints }) =>
      actor.startsWith("linear:") &&
      hints.emailVerifiedBy === "provider" &&
      verified.get(hints.email ?? "")?.personId !== undefined
  );
  expect(matches.length).toBeGreaterThan(10);
  expect(
    matches.every(
      ({ personId, hints }) =>
        personId === verified.get(hints.email ?? "")?.personId
    )
  ).toBe(true);
  expect(
    set.actors.some(
      ({ actor, personId }) => actor.startsWith("linear:") && personId === null
    )
  ).toBe(true);
});

test("git actors with a self-asserted member email are unknown or someone else", () => {
  const git = set.actors.filter(({ actor }) => actor.startsWith("git:"));
  expect(
    git.every(({ hints }) => hints.emailVerifiedBy === "self-asserted")
  ).toBe(true);
  const impostors = git.filter(({ hints, personId }) => {
    const owner = verified.get(hints.email ?? "");
    return owner !== undefined && owner.personId !== personId;
  });
  expect(impostors.some(({ personId }) => personId === null)).toBe(true);
  expect(impostors.some(({ personId }) => personId !== null)).toBe(true);
});

test("dev and test phrasing share no template and no long word", () => {
  const strings = (book: typeof devPhrases) =>
    Object.entries(book)
      .filter(([name]) => name !== "concepts" && name !== "qualifiers")
      .flatMap(([name, pool]) =>
        (pool as string[]).map((text) => [name, text] as const)
      );
  const words = (pool: string, book: typeof devPhrases) =>
    new Set(
      strings(book)
        .filter(([name]) => name === pool)
        .flatMap(
          ([, text]) =>
            text.replace(placeholder, "").toLowerCase().match(longWord) ?? []
        )
    );
  const dev = new Set(strings(devPhrases).map(([, text]) => text));
  expect(strings(testPhrases).filter(([, text]) => dev.has(text))).toEqual([]);
  for (const pool of new Set(strings(devPhrases).map(([name]) => name))) {
    const shared = [...words(pool, devPhrases)].filter((word) =>
      words(pool, testPhrases).has(word)
    );
    expect(shared).toEqual([]);
  }
  const concepts = (book: typeof devPhrases) =>
    new Set(book.concepts.flat().map(({ slug }) => slug));
  expect(
    [...concepts(devPhrases)].filter((slug) => concepts(testPhrases).has(slug))
  ).toEqual([]);
});
