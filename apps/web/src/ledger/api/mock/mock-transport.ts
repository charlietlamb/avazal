import type { Transport } from "@/ledger/api/contract/operations";
import type { Handlers } from "@/ledger/api/mock/handler";
import { authHandlers } from "@/ledger/api/mock/handlers/auth-handlers";
import { chainHandlers } from "@/ledger/api/mock/handlers/chain-handlers";
import { eventHandlers } from "@/ledger/api/mock/handlers/event-handlers";
import { peopleHandlers } from "@/ledger/api/mock/handlers/people-handlers";
import { settingsHandlers } from "@/ledger/api/mock/handlers/settings-handlers";
import { sourceHandlers } from "@/ledger/api/mock/handlers/source-handlers";
import { triggerHandlers } from "@/ledger/api/mock/handlers/trigger-handlers";
import { createStore } from "@/ledger/api/mock/store";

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
