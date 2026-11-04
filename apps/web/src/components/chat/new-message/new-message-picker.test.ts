import { describe, expect, test } from "bun:test";
import type { Member, Usergroup } from "@avazal/schema/chat";
import { ChatWorkspaceId, ExternalId } from "@avazal/schema/chat-ids";
import {
  firstNames,
  MAX_RECIPIENTS,
  pickerItems,
  withRecipients,
} from "@/components/chat/new-message/new-message-picker";

const person = (name: string, fields: Partial<Member> = {}): Member => ({
  workspaceId: ChatWorkspaceId.make("chws_test"),
  externalId: ExternalId.make(`U0${name.toUpperCase().replaceAll(" ", "")}`),
  orgExternalId: null,
  kind: "person",
  name,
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
  ...fields,
});

const me = person("Charlie Lamb");
const maya = person("Maya Chen");
const daniel = person("Daniel Ortiz");
const dana = person("Dana Fox", { deleted: true });
const bot = person("Data Bot", { kind: "bot" });
const team: Usergroup = {
  externalId: ExternalId.make("S0DATA"),
  handle: "data-team",
  name: "Data team",
  description: null,
  memberIds: [maya.externalId, daniel.externalId, me.externalId],
};

const sources = {
  channels: [],
  groups: [team],
  me: me.externalId,
  people: [me, maya, daniel, dana, bot],
  picked: [maya],
};

const describeItem = (item: ReturnType<typeof pickerItems>[number]) => {
  switch (item.kind) {
    case "person":
      return `person:${item.member.name}`;
    case "channel":
      return `channel:${item.conversation.name}`;
    default:
      return `group:${item.group.handle}:${item.adds.length}`;
  }
};

describe("new message picker", () => {
  test("matches people and groups, skipping you, picked, gone and bots", () => {
    expect(pickerItems("da", sources).map(describeItem)).toEqual([
      "person:Daniel Ortiz",
      "group:data-team:1",
    ]);
  });

  test("nothing to show until you type", () => {
    expect(pickerItems("  ", sources)).toEqual([]);
  });

  test("adding recipients dedupes and caps the group", () => {
    expect(withRecipients([maya], [maya, daniel]).map((m) => m.name)).toEqual([
      "Maya Chen",
      "Daniel Ortiz",
    ]);
    const crowd = Array.from({ length: 12 }, (_, index) =>
      person(`Person ${index}`)
    );
    expect(withRecipients([], crowd)).toHaveLength(MAX_RECIPIENTS);
  });

  test("names the group by first names", () => {
    expect(firstNames([maya, daniel])).toBe("Maya, Daniel");
    expect(firstNames([person("Sam", { displayName: "Sammy K" })])).toBe(
      "Sammy"
    );
  });
});
