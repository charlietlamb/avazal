import type { Transport } from "@/api/contract/operations";
import type { Handlers } from "@/api/mock/handler";
import { authHandlers } from "@/api/mock/handlers/auth-handlers";
import { chainHandlers } from "@/api/mock/handlers/chain-handlers";
import { eventHandlers } from "@/api/mock/handlers/event-handlers";
import { peopleHandlers } from "@/api/mock/handlers/people-handlers";
import { settingsHandlers } from "@/api/mock/handlers/settings-handlers";
import { sourceHandlers } from "@/api/mock/handlers/source-handlers";
import { triggerHandlers } from "@/api/mock/handlers/trigger-handlers";
import { createStore } from "@/api/mock/store";

const handlers: Handlers = {
  ...eventHandlers,
  ...chainHandlers,
  ...peopleHandlers,
  ...sourceHandlers,
  ...triggerHandlers,
  ...settingsHandlers,
  ...authHandlers,
};

const store = createStore();

export const mockTransport: Transport = async (name, input) =>
  structuredClone(handlers[name](store, input));
