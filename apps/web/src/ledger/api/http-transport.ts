import { TRACE_ID_HEADER } from "@avazal/schema/errors";
import type { Contract, Transport } from "@/ledger/api/contract/transport";
import { ApiError } from "@/lib/network/api";

const errorBody = (response: Response): Promise<unknown> =>
  response.json().catch(() => null);

export const httpTransport =
  <Operations extends Contract<Operations>>(
    baseUrl: string
  ): Transport<Operations> =>
  async (name, input) => {
    const path = `${baseUrl}/v1/${String(name)}`;
    const response = await fetch(path, {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    });
    if (!response.ok) {
      throw new ApiError(
        path,
        response.status,
        await errorBody(response),
        response.headers.get(TRACE_ID_HEADER)
      );
    }
    return response.json();
  };
