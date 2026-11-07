import { expect, test } from "bun:test";
import type { Member } from "@avazal/schema/chat/chat";
import { ChatWorkspaceId, ExternalId } from "@avazal/schema/chat/ids";
import {
  firstName,
  firstWord,
  membersById,
} from "@/chat/directory/chat-directory";

const maya: Member = {
  workspaceId: ChatWorkspaceId.make("chws_directory"),
  externalId: ExternalId.make("U0MAYA"),
  orgExternalId: null,
  kind: "person",
  name: "Maya Lin",
  displayName: null,
  title: null,
  email: null,
  avatarUrl: null,
  avatarImages: [],
  timeZone: null,
  pronouns: null,
  fields: [],
  status: null,
  deleted: false,
  guest: false,
  admin: false,
};

test("firstWord keeps the text before the first space", () => {
  expect(firstWord("Maya Lin")).toBe("Maya");
  expect(firstWord("Cher")).toBe("Cher");
  expect(firstWord("")).toBe("");
});

test("firstName falls back to Someone for an unknown member", () => {
  const members = membersById([maya]);
  expect(firstName(members, "U0MAYA")).toBe("Maya");
  expect(firstName(members, "U0NOBODY")).toBe("Someone");
});
