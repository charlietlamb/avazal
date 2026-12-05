import type { Contract, Transport } from "@/ledger/api/contract/transport";
import { LedgerError } from "@/ledger/api/ledger-error";

export const httpTransport =
  <Operations extends Contract<Operations>>(
    baseUrl: string
  ): Transport<Operations> =>
  async (name, input) => {
    const operation = String(name);
    const response = await fetch(`${baseUrl}/v1/${operation}`, {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    });
    const body = await response.json();
    if (!response.ok) {
      throw new LedgerError(
        operation,
        body.message ?? response.statusText,
        body.hint
      );
    }
    return body;
  };
