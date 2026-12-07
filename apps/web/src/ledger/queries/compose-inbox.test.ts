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

test("an asker reads as their linked person, then their stated name, then the key", () => {
  expect(
    personOf(people, { actor, person: maya.id, name: "Maya P" }).name
  ).toBe("Maya Patel");
  expect(personOf(people, { actor, name: "Ines Moreau" }).name).toBe(
    "Ines Moreau"
  );
  expect(personOf(people, { actor }).name).toBe("U07INES2KQ");
});

test("an asker linked to someone outside the team shows their stated name and photo in the row and the header", () => {
  const image = "https://avatars.slack-edge.com/ayush.png";
  const view = composeInboxItem(
    {
      asker: { actor, person: "per_ayush", name: "Ayush" },
      cause: {
        _tag: "asked",
        event: {
          actor,
          person: "per_ayush",
          type: "slack.message.posted",
          data: { actorName: "Ayush Shah", actorImage: image },
        },
      },
      place: { source: "slack" },
    } as unknown as InboxItem,
    people
  );
  const ayush = { id: actor, name: "Ayush", image };
  expect(view.asker).toEqual(ayush);
  expect(view.face).toEqual({ kind: "person", person: ayush });
});
