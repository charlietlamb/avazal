import type { PendingOperations } from "@/ledger/api/contract/pending-operations";
import type { DashboardOperations } from "@/ledger/api/contract/server-operations";
import type { Contract, Transport } from "@/ledger/api/contract/transport";
import { LedgerError } from "@/ledger/api/ledger-error";
import { readFixture } from "@/ledger/api/mock/fixture";
import type { HandlersOf } from "@/ledger/api/mock/handler";
import { authHandlers } from "@/ledger/api/mock/handlers/auth-handlers";
import { eventHandlers } from "@/ledger/api/mock/handlers/event-handlers";
import { peopleHandlers } from "@/ledger/api/mock/handlers/people-handlers";
import { serverHandlers } from "@/ledger/api/mock/handlers/server-handlers";
import { settingsHandlers } from "@/ledger/api/mock/handlers/settings-handlers";
import { triggerHandlers } from "@/ledger/api/mock/handlers/trigger-handlers";
import { createStore } from "@/ledger/api/mock/store";

const store = createStore();

const serve =
  <Operations extends Contract<Operations>>(
    handlers: HandlersOf<Operations>
  ): Transport<Operations> =>
  (name, input) =>
    Promise.resolve().then(() => {
      if (readFixture().fail?.includes(String(name))) {
        throw new LedgerError(String(name), "The mock was told to fail.");
      }
      return structuredClone(handlers[name](store, input));
    });

export const mockServerTransport = serve<DashboardOperations>(serverHandlers);

export const mockTransport = serve<PendingOperations>({
  ...eventHandlers,
  ...peopleHandlers,
  ...triggerHandlers,
  ...settingsHandlers,
  ...authHandlers,
});
