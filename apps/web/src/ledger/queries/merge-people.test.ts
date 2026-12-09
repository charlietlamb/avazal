import { expect, test } from "bun:test";
import type { Person } from "@/ledger/api/contract/person";
import { mergedPerson, mergeInDirectory } from "@/ledger/queries/merge-people";

const github = {
  id: "github:user:og1",
  name: "og1",
  member: false,
  team: false,
  image: "https://github.com/og1.png",
  accounts: [{ key: "github:user:og1", kind: "github", handle: "og1" }],
} as Person;
const slack = {
  id: "per_owen",
  personId: "per_owen",
  name: "Owen",
  member: false,
  team: false,
  image: "/owen.png",
  accounts: [{ key: "slack:user:T1:U1", kind: "slack", handle: "Owen" }],
} as Person;
const member = {
  ...slack,
  id: "per_member",
  name: "Owen Grant",
  member: true,
  team: true,
};

test("the person with a non-GitHub account lends their name and photo", () => {
  const merged = mergedPerson(github, slack);
  expect(merged).toMatchObject({
    id: "per_owen",
    name: "Owen",
    image: "/owen.png",
  });
  expect(merged.accounts.map(({ key }) => key)).toEqual([
    "github:user:og1",
    "slack:user:T1:U1",
  ]);
});

test("the same name wins whichever way round the pair is picked", () => {
  expect(mergedPerson(slack, github).name).toBe("Owen");
});

test("an Avazal member's name wins and the member and team flags carry over", () => {
  const merged = mergedPerson(slack, { ...github, member: false }, "per_x");
  expect(merged.id).toBe("per_x");
  expect(mergedPerson(github, member)).toMatchObject({
    name: "Owen Grant",
    member: true,
    team: true,
  });
});

test("the directory drops the source and keeps the viewed id", () => {
  const next = mergeInDirectory(
    { items: [github, slack] },
    github.id,
    slack.id,
    github.id
  );
  expect(next.items).toHaveLength(1);
  expect(next.items[0]).toMatchObject({ id: github.id, name: "Owen" });
});

test("an unknown pair leaves the directory alone", () => {
  const directory = { items: [github] };
  expect(mergeInDirectory(directory, "a", "b", "a")).toBe(directory);
});
