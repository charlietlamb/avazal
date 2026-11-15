import { describe, expect, test } from "bun:test";
import type { Member } from "@avazal/schema/chat/chat";
import { ExternalId } from "@avazal/schema/chat/ids";
import { isPerson, memberFaces } from "@/chat/directory/conversation-members";

const id = (value: string) => ExternalId.make(value);
const member = (value: string) => ({ externalId: id(value) }) as Member;

describe("memberFaces", () => {
  test("uses recent authors until the member list loads", () => {
    expect(memberFaces([id("U1"), id("U2")], [])).toEqual([id("U1"), id("U2")]);
  });

  test("puts recent authors first, then every other listed member", () => {
    expect(
      memberFaces(
        [id("U2"), id("GONE")],
        [member("U1"), member("U2"), member("U3")]
      )
    ).toEqual([id("U2"), id("U1"), id("U3")]);
  });
});

describe("isPerson", () => {
  test("leaves agents, apps and Slackbot out of the people list", () => {
    const kinds = ["person", "bot", "app", "system"] as const;
    expect(kinds.map((kind) => isPerson({ kind } as Member))).toEqual([
      true,
      false,
      false,
      false,
    ]);
  });
});
