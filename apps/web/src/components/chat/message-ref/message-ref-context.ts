import { createContext, use } from "react";

export type MessageRefSize = "compact" | "timeline";

export const MessageRefContext = createContext<MessageRefSize>("timeline");

export const useMessageRefSize = () => use(MessageRefContext);
