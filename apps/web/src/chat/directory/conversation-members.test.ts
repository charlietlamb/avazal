import { describe, expect, test } from "bun:test";
import type { Member } from "@avazal/schema/chat/chat";
import { ExternalId } from "@avazal/schema/chat/ids";
import { memberFaces } from "@/chat/directory/conversation-members";

const id = (value: string) => ExternalId.make(value);
const member = (value: string) => ({ externalId: id(value) }) as Member;

describe("memberFaces", () => {
  test("uses recent authors until the member list loads", () => {
    expect(memberFaces([id("U1"), id("U2")], [])).toEqual([id("U1"), id("U2")]);
  });

  test("puts recent authors first, then every other member including apps", () => {
    expect(
      memberFaces(
        [id("U2"), id("GONE")],
        [member("U1"), member("U2"), member("B1")]
      )
    ).toEqual([id("U2"), id("U1"), id("B1")]);
  });
});
