import { expect, test } from "bun:test";
import { ChatWorkspaceId, ConversationId } from "@avazal/schema/chat/ids";
import { DocumentId } from "@avazal/schema/documents/documents";
import { recentPlaceSpace } from "@/command-menu/recent/recent-place-space";
import type { RecentPlace } from "@/command-menu/recent/recent-places";
import type { RailSpace } from "@/components/shell/rail/rail-spaces";
import { sectionTab, settingsTab } from "@/tabs/store/tab-schema";

const chat: RecentPlace = {
  id: "chcv_a",
  kind: "chat",
  conversationId: ConversationId.make("chcv_a"),
  workspaceId: ChatWorkspaceId.make("chws_a"),
  title: "design",
  glyph: "channel",
  image: null,
};

test.each<[string, RecentPlace, RailSpace | undefined]>([
  ["a conversation", chat, "chat"],
  ["chat home", { id: "home:chat", kind: "home" }, "chat"],
  [
    "a thread",
    { id: "t1", subject: "Hi", from: "Maya", fromEmail: "maya@a.co" },
    "mail",
  ],
  ["mail home", { id: "home:mail", kind: "home" }, "mail"],
  ["drafts", sectionTab("drafts"), "mail"],
  ["calendar", sectionTab("calendar"), "calendar"],
  [
    "a document",
    { id: DocumentId.make("doc_a"), kind: "document", title: "Plan" },
    "files",
  ],
  ["files home", { id: "home:files", kind: "home" }, "files"],
  ["agents home", { id: "home:agents", kind: "home" }, "agents"],
  ["settings", settingsTab("labels"), undefined],
])("%s files under %p", (_, place, space) => {
  expect(recentPlaceSpace(place)).toBe(space);
});
