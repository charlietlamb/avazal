import type { PendingOperations } from "@/ledger/api/contract/pending-operations";
import type { DashboardOperations } from "@/ledger/api/contract/server-operations";
import type { Transport } from "@/ledger/api/contract/transport";
import { LedgerError } from "@/ledger/api/ledger-error";

const defaultApiUrl = import.meta.env.PROD ? "/api/ledger" : undefined;
const apiUrl =
  import.meta.env.VITE_DEMO_SITE === "true"
    ? undefined
    : import.meta.env.VITE_LEDGER_API_URL || defaultApiUrl;

export const showsSampleData = !apiUrl;

let mock:
  | Promise<typeof import("@/ledger/api/mock/mock-transport")>
  | undefined;

const loadMock = () => {
  mock ??= import("@/ledger/api/mock/mock-transport");
  return mock;
};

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

export const sample: Transport<PendingOperations> = apiUrl
  ? (name) => Promise.reject(new LedgerError(String(name), "Not available yet"))
  : async (name, input) => (await loadMock()).mockTransport(name, input);
