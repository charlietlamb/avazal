import type { Transport } from "@/ledger/api/contract/operations";
import { LedgerError } from "@/ledger/api/ledger-error";

export const httpTransport =
  (baseUrl: string): Transport =>
  async (name, input) => {
    const response = await fetch(`${baseUrl}/v1/${name}`, {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    });
    const body = await response.json();
    if (!response.ok) {
      throw new LedgerError(
        name,
        body.message ?? response.statusText,
        body.hint
      );
    }
    return body;
  };
