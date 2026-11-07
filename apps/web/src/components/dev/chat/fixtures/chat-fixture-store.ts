import { chatBoard } from "@avazal/fixtures/chat-boards";
import {
  fixtureConversation,
  fixtureMembers,
} from "@/components/dev/chat/fixtures/chat-fixture-board";
import { FIXTURE_NOW } from "@/components/dev/mail/fixtures/mail-fixture-builders";

export const FIXTURE_BOARD = chatBoard(FIXTURE_NOW);
export const FIXTURE_MEMBERS = fixtureMembers(FIXTURE_BOARD);
export const FIXTURE_CONVERSATIONS =
  FIXTURE_BOARD.conversations.map(fixtureConversation);
