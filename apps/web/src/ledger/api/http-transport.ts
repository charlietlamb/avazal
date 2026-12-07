import type { Contract, Transport } from "@/ledger/api/contract/transport";
import { LedgerError } from "@/ledger/api/ledger-error";

const errorBody = (response: Response): Promise<unknown> =>
  response.json().catch(() => null);

export const httpTransport =
  <Operations extends Contract<Operations>>(
    baseUrl: string
  ): Transport<Operations> =>
  async (name, input) => {
    const response = await fetch(`${baseUrl}/v1/${String(name)}`, {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    });
    if (!response.ok) {
      throw new LedgerError(
        String(name),
        response.status,
        await errorBody(response),
        response.headers.get("x-trace-id")
      );
    }
    return response.json();
  };
