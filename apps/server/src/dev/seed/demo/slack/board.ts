import type { ChatBoard } from "@avazal/fixtures/chat-board-builders";
import { id } from "@avazal/fixtures/chat-board-builders";
import { BOARD_ME } from "@avazal/fixtures/chat-boards";
import { COMPANY } from "@avazal/fixtures/story";
import { conversationsOf } from "./conversations";
import { emoji, members, orgs, presence, usergroups } from "./people";

export const demoBoard = (now: Date): ChatBoard => ({
  workspace: {
    externalId: id("T0AUTUMN"),
    name: COMPANY.name,
    domain: COMPANY.slug,
    iconUrl: COMPANY.logo,
    ownAppId: id("A0AUTUMNBILL"),
    plan: "paid",
  },
  me: BOARD_ME,
  usergroups,
  orgs,
  members,
  emoji,
  conversations: conversationsOf(now),
  presence,
});
