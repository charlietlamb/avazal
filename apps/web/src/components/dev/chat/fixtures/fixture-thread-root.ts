import type { ChatData } from "@/chat/data/chat-data";

export const fixtureThreadRoot = (data: ChatData) =>
  data.messages.data?.messages.find(
    (message) => (message.thread?.replyCount ?? 0) > 0
  );
