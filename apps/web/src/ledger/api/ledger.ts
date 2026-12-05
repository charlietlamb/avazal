import type { Transport } from "@/ledger/api/contract/operations";

const apiUrl = import.meta.env.VITE_LEDGER_API_URL;

export const showsSampleData = !apiUrl;

let transport: Promise<Transport> | undefined;

const loadTransport = (): Promise<Transport> => {
  transport ??= apiUrl
    ? import("@/ledger/api/http-transport").then(({ httpTransport }) =>
        httpTransport(apiUrl)
      )
    : import("@/ledger/api/mock/mock-transport").then(
        ({ mockTransport }) => mockTransport
      );
  return transport;
};

export const ledger: Transport = async (name, input) =>
  (await loadTransport())(name, input);
