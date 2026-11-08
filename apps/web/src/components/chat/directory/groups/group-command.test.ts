import { expect, test } from "bun:test";
import type { Usergroup } from "@avazal/schema/chat/chat";
import { ExternalId } from "@avazal/schema/chat/ids";
import {
  groupCommand,
  groupDraft,
} from "@/components/chat/directory/groups/group-command";

const design = {
  externalId: ExternalId.make("S0DESIGN"),
  name: "Design",
  handle: "design",
  description: "Product design",
} as unknown as Usergroup;

test("a new group starts empty and creates with a trimmed name", () => {
  expect(groupDraft(null)).toEqual({ description: "", handle: "", name: "" });
  expect(
    groupCommand(null, {
      description: "Infra and tooling",
      handle: "platform",
      name: "  Platform  ",
    })
  ).toEqual({
    _tag: "Create",
    name: "Platform",
    handle: "platform",
    description: "Infra and tooling",
  });
});

test("an existing group starts from its values and updates by id", () => {
  const draft = groupDraft(design);
  expect(draft).toEqual({
    description: "Product design",
    handle: "design",
    name: "Design",
  });
  expect(
    groupCommand(design, { ...draft, description: "Design systems" })
  ).toEqual({
    _tag: "Update",
    id: design.externalId,
    name: "Design",
    handle: "design",
    description: "Design systems",
  });
});

test("an invalid handle or a blank name gives no command", () => {
  expect(
    groupCommand(null, { description: "", handle: "Not A Handle", name: "Ops" })
  ).toBeNull();
  expect(
    groupCommand(null, { description: "", handle: "ops", name: "   " })
  ).toBeNull();
});
