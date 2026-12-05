import type { PendingOperations } from "@/ledger/api/contract/pending-operations";
import type { DashboardOperations } from "@/ledger/api/contract/server-operations";
import type { Contract, Transport } from "@/ledger/api/contract/transport";
import type { HandlersOf } from "@/ledger/api/mock/handler";
import { authHandlers } from "@/ledger/api/mock/handlers/auth-handlers";
import { chainHandlers } from "@/ledger/api/mock/handlers/chain-handlers";
import { eventHandlers } from "@/ledger/api/mock/handlers/event-handlers";
import { peopleHandlers } from "@/ledger/api/mock/handlers/people-handlers";
import { serverHandlers } from "@/ledger/api/mock/handlers/server-handlers";
import { settingsHandlers } from "@/ledger/api/mock/handlers/settings-handlers";
import { sourceHandlers } from "@/ledger/api/mock/handlers/source-handlers";
import { triggerHandlers } from "@/ledger/api/mock/handlers/trigger-handlers";
import { createStore } from "@/ledger/api/mock/store";

const store = createStore();

const serve =
  <Operations extends Contract<Operations>>(
    handlers: HandlersOf<Operations>
  ): Transport<Operations> =>
  async (name, input) =>
    structuredClone(handlers[name](store, input));

export const mockServerTransport = serve<DashboardOperations>(serverHandlers);

export const mockTransport = serve<PendingOperations>({
  ...eventHandlers,
  ...chainHandlers,
  ...peopleHandlers,
  ...sourceHandlers,
  ...triggerHandlers,
  ...settingsHandlers,
  ...authHandlers,
});
