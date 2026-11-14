import { expect, test } from "bun:test";
import { appMember, person } from "@avazal/fixtures/chat-board-builders";
import type { Member, Usergroup } from "@avazal/schema/chat/chat";
import { ChatWorkspaceId, ExternalId } from "@avazal/schema/chat/ids";
import { orgsById } from "@/chat/channels/channel-admin";
import { isPickable, pickerOptions } from "@/chat/directory/member-picker";
import { isAddableApp } from "@/chat/workspace/app-profile";

const workspaceId = ChatWorkspaceId.make("chws_autumn");
const id = ExternalId.make;

const member = (
  externalId: string,
  name: string,
  org = "E0AUTUMN"
): Member => ({
  workspaceId,
  ...person(externalId, name, "Title", { orgExternalId: id(org) }),
});

const sarah = member("U0SARAH", "Sarah Kim");
const sam = member("U0SAM", "Sam Alvarez");
const sasha = member("U0SASHA", "Sasha Novak", "E0NORTHWIND");
const priya = member("U0PRIYA", "Priya Raman");
const bot: Member = { workspaceId, ...appMember("U0BOT", "Sales bot") };

const orgs = orgsById([
  {
    externalId: id("E0AUTUMN"),
    name: "Autumn",
    domain: null,
    iconUrl: null,
    isHome: true,
  },
  {
    externalId: id("E0NORTHWIND"),
    name: "Northwind",
    domain: null,
    iconUrl: null,
    isHome: false,
  },
]);

const sales: Usergroup = {
  externalId: id("S0SALES"),
  handle: "sales-team",
  name: "Sales",
  description: null,
  memberIds: [sarah.externalId, sam.externalId, sasha.externalId],
};

const options = (query: string, picked: readonly Member[] = []) =>
  pickerOptions({
    existing: new Set([sam.externalId]),
    groups: [sales],
    orgs,
    people: [sarah, sam, sasha, priya, bot],
    picked,
    query,
  });

test("people who can be added come first, then groups, members and external people", () => {
  expect(
    options("sa").map((option) =>
      option.kind === "person"
        ? [option.member.name, option.state, isPickable(option)]
        : [option.group.handle, option.members.length, isPickable(option)]
    )
  ).toEqual([
    ["Sarah Kim", "available", true],
    ["sales-team", 1, true],
    ["Sam Alvarez", "member", false],
    ["Sasha Novak", "external", false],
  ]);
});

test("picked people, apps and non-matches drop out", () => {
  expect(
    options("", [sarah]).map(
      (option) => option.kind === "person" && option.member.name
    )
  ).toEqual(["Priya Raman", "Sam Alvarez", "Sasha Novak"]);
});

test("a group adds only the people who can still be added", () => {
  const [group] = options("sales", [sarah]);
  expect(group?.kind === "group" ? group.members : null).toEqual([]);
});

test("adding apps offers only apps, never people", () => {
  expect(
    pickerOptions({
      existing: new Set(),
      groups: [],
      invitable: isAddableApp,
      orgs,
      people: [sarah, bot],
      picked: [],
      query: "sa",
    }).map((option) => option.kind === "person" && option.member.name)
  ).toEqual(["Sales bot"]);
});
