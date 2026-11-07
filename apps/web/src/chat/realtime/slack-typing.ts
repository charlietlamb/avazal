import type { SlackTypingRequest } from "@avazal/schema/desktop/desktop";
import { desktop } from "@/lib/desktop/desktop";

const IGNORE = () => undefined;

export const sendSlackTyping = (request: SlackTypingRequest) => {
  desktop?.invoke("sendSlackTyping", request).catch(IGNORE);
};
