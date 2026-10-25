import type { ChatProviderId } from "@avazal/schema/chat-ids";

export const PROVIDER_LABEL: Readonly<Record<ChatProviderId, string>> = {
  slack: "Slack",
  teams: "Teams",
  sandbox: "Sandbox",
};

export const CONNECTABLE_PROVIDERS: readonly [
  ChatProviderId,
  ...ChatProviderId[],
] = ["slack"];

export const [CONNECTABLE] = CONNECTABLE_PROVIDERS;
