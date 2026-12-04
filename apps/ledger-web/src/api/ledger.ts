import type { Transport } from "@/api/contract/operations";

const apiUrl = import.meta.env.VITE_LEDGER_API_URL;

let transport: Promise<Transport> | undefined;

const loadTransport = (): Promise<Transport> => {
  transport ??= apiUrl
    ? import("@/api/http-transport").then(({ httpTransport }) =>
        httpTransport(apiUrl)
      )
    : import("@/api/mock/mock-transport").then(
        ({ mockTransport }) => mockTransport
      );
  return transport;
};

export const ledger: Transport = async (name, input) =>
  (await loadTransport())(name, input);
