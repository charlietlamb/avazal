import { useChatUnread } from "@/tabs/use-chat-unread";

const CONNECTED_ONLY = [] as const;

export const useChatRailUnread = () => useChatUnread(CONNECTED_ONLY).total;
