import type { PendingOperations } from "@/ledger/api/contract/pending-operations";
import type { DashboardOperations } from "@/ledger/api/contract/server-operations";
import type { Transport } from "@/ledger/api/contract/transport";

const apiUrl = import.meta.env.VITE_LEDGER_API_URL;

export const showsSampleData = !apiUrl;

const loadMock = () => import("@/ledger/api/mock/mock-transport");

type Server = Transport<DashboardOperations>;

let server: Promise<Server> | undefined;

const loadServer = (): Promise<Server> => {
  server ??= apiUrl
    ? import("@/ledger/api/http-transport").then(({ httpTransport }) =>
        httpTransport<DashboardOperations>(apiUrl)
      )
    : loadMock().then(({ mockServerTransport }) => mockServerTransport);
  return server;
};

export const ledger: Server = async (name, input) =>
  (await loadServer())(name, input);

export const sample: Transport<PendingOperations> = async (name, input) =>
  (await loadMock()).mockTransport(name, input);
