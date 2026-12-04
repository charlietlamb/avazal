export const jsonRpcError = (
  status: number,
  code: number,
  message: string,
  headers: HeadersInit = {}
) =>
  Response.json(
    { jsonrpc: "2.0", error: { code, message }, id: null },
    { status, headers }
  );
