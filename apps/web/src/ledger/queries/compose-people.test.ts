import { expect, test } from "bun:test";
import type { ServerOutput } from "@/ledger/api/contract/server-operations";
import { composePeople, peopleRefs } from "@/ledger/queries/compose-people";

const owenSlack = "slack:user:T1:U0AV9PNNMS7";
const directory = {
  items: [
    {
      personId: "per_charlie",
      name: "Charlie Lamb",
      member: true,
      team: true,
      accounts: [{ actor: "github:user:charlietlamb" }],
    },
    {
      personId: "per_owen",
      name: "Owen",
      member: false,
      team: true,
      image: "https://avatars.slack-edge.com/owen.png",
      accounts: [{ actor: owenSlack, name: "Owen" }],
    },
    {
      name: "Unlinked",
      member: false,
      team: false,
      accounts: [{ actor: "slack:user:T1:UX" }],
    },
  ],
} as unknown as ServerOutput<"people.directory">;

test("a linked person who has not joined Avazal resolves to their name like a member does", () => {
  const people = peopleRefs(composePeople(directory));
  expect(people.get("per_owen")).toEqual({
    id: "per_owen",
    name: "Owen",
    image: "https://avatars.slack-edge.com/owen.png",
  });
  expect(people.get("per_charlie")?.name).toBe("Charlie Lamb");
  expect([...people.keys()]).toEqual(["per_charlie", "per_owen"]);
});

test("an account with no stated name shows a readable handle, never its raw id", () => {
  const [, , unlinked] = composePeople(directory).items;
  expect(unlinked?.accounts.map((account) => account.handle)).toEqual([
    "Unknown",
  ]);
});

test("a teammate who has not joined Avazal is on the team but not a member", () => {
  const [charlie, owen, unlinked] = composePeople(directory).items;
  expect([charlie?.team, owen?.team, unlinked?.team]).toEqual([
    true,
    true,
    false,
  ]);
  expect([charlie?.member, owen?.member]).toEqual([true, false]);
});
