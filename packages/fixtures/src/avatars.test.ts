import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { avatarPeople, PUBLIC_DIR, renderAvatar } from "./avatars";
import { AVATARS } from "./story";

describe("demo avatars", () => {
  test("every committed avatar is the pinned Notionists render of its person", () => {
    const stale = avatarPeople.filter(
      (person) =>
        readFileSync(join(PUBLIC_DIR, person.avatar), "utf8") !==
        renderAvatar(person.name)
    );
    expect(stale.map((person) => person.name)).toEqual([]);
  });

  test("the avatar folder holds exactly one distinct face per person", () => {
    const committed = readdirSync(join(PUBLIC_DIR, AVATARS)).toSorted();
    const expected = avatarPeople
      .map((person) => basename(person.avatar))
      .toSorted();
    const faces = new Set(
      avatarPeople.map((person) => renderAvatar(person.name))
    );
    expect(committed).toEqual(expected);
    expect(faces.size).toBe(avatarPeople.length);
  });
});
