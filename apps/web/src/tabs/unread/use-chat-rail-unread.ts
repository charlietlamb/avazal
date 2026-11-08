import { useChatUnread } from "@/tabs/unread/use-chat-unread";

const CONNECTED_ONLY = [] as const;

export const useChatRailUnread = () => useChatUnread(CONNECTED_ONLY).total;
