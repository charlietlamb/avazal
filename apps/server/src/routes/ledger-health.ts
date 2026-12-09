import { Schema } from "effect";
import type { Fetch } from "../http/server-busy";

const DEEP_HEALTH_PATH = "/healthz/deep";

const Report = Schema.Struct(
  { ok: Schema.Boolean },
  Schema.Record({ key: Schema.String, value: Schema.Unknown })
);

const decodeReport = Schema.decodeUnknownPromise(Report);

const reportOf = (response: Response) =>
  response
    .json()
    .then(decodeReport)
    .catch(() => ({ ok: false, status: response.status }));

export const withLedgerHealth =
  (handle: Fetch, ledger: Fetch): Fetch =>
  async (request) => {
    if (new URL(request.url).pathname !== DEEP_HEALTH_PATH) {
      return handle(request);
    }
    const [workspace, ledgerReport] = await Promise.all([
      handle(request).then(reportOf),
      ledger(new Request(request.url)).then(reportOf),
    ]);
    const ok = workspace.ok && ledgerReport.ok;
    return Response.json(
      { ...workspace, ok, ledger: ledgerReport },
      { status: ok ? 200 : 503, headers: { "cache-control": "no-store" } }
    );
  };
