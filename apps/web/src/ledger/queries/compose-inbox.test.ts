import { expect, test } from "bun:test";
import type { PersonRef } from "@/ledger/api/contract/person";
import {
  composeInboxItem,
  type InboxItem,
  type People,
  personOf,
} from "@/ledger/queries/compose-inbox";

const maya: PersonRef = { id: "per_maya", name: "Maya Patel" };
const people: People = new Map([[maya.id, maya]]);
const actor = "slack:user:T1:U07INES2KQ";

test("an asker reads as their linked person, then their stated name, never their Slack id", () => {
  expect(
    personOf(people, { actor, person: maya.id, name: "Maya P" }).name
  ).toBe("Maya Patel");
  expect(personOf(people, { actor, name: "Ines Moreau" }).name).toBe(
    "Ines Moreau"
  );
  expect(personOf(people, { actor }).name).toBe("Unknown");
});

test.each([
  ["linked to someone outside the team", { person: "per_ayush" }],
  ["with no person yet", {}],
] as const)("an asker %s shows their stated name and photo in the row and the header", (_, linked) => {
  const image = "https://avatars.slack-edge.com/ayush.png";
  const view = composeInboxItem(
    {
      asker: { actor, ...linked, name: "Ayush" },
      cause: {
        _tag: "asked",
        event: {
          actor,
          ...linked,
          type: "slack.message.posted",
          data: { actorName: "Ayush Shah", actorImage: image },
        },
      },
      place: { source: "slack" },
      title: "Can you check this :eyes:",
    } as unknown as InboxItem,
    people
  );
  expect(view.item.title).toBe("Can you check this 👀");
  const ayush = { id: actor, name: "Ayush", image };
  expect(view.asker).toEqual(ayush);
  expect(view.face).toEqual({ kind: "person", person: ayush });
});

const shipped = {
  _tag: "finished",
  news: "live",
  event: {
    actor: "github:bot:capy-ai",
    type: "github.pull_request.closed",
    data: { actorName: "capy-ai[bot]" },
  },
};

test.each([
  [
    "on Slack",
    { actor, person: "per_dominik", name: "Dominik", image: "/dominik.png" },
    "/dominik.png",
  ],
  [
    "on GitHub",
    { actor: "github:user:dominik" },
    "https://github.com/dominik.png?size=64",
  ],
] as const)("an asker %s keeps their photo when someone else caused the item", (_, asker, image) => {
  const view = composeInboxItem(
    {
      asker,
      cause: shipped,
      place: { source: "slack" },
      title: "Ship it",
    } as unknown as InboxItem,
    new Map([["per_dominik", { id: "per_dominik", name: "Dominik" }]])
  );
  expect(view.asker.image).toBe(image);
});
