import { Data } from "effect";
import {
  type LedgerApiConfigShape,
  MCP_PATH,
  PROTECTED_RESOURCE_PATH,
} from "./config";

type Handler = (request: Request) => Promise<Response>;

type LedgerTarget = Data.TaggedEnum<{
  Ledger: { readonly path: string };
  Retired: object;
  Workspace: object;
}>;

const LedgerTarget = Data.taggedEnum<LedgerTarget>();

const RETIRED_ON_LEGACY_HOST: ReadonlySet<string> = new Set([
  MCP_PATH,
  PROTECTED_RESOURCE_PATH,
]);

const targetOf = (
  { legacyHost, mount, resourceMetadata }: LedgerApiConfigShape,
  { hostname, pathname }: URL
): LedgerTarget => {
  if (hostname === legacyHost) {
    return RETIRED_ON_LEGACY_HOST.has(pathname)
      ? LedgerTarget.Retired()
      : LedgerTarget.Ledger({ path: pathname });
  }
  if (pathname === mount || pathname.startsWith(`${mount}/`)) {
    return LedgerTarget.Ledger({ path: pathname.slice(mount.length) || "/" });
  }
  if (pathname === new URL(resourceMetadata).pathname) {
    return LedgerTarget.Ledger({ path: PROTECTED_RESOURCE_PATH });
  }
  return LedgerTarget.Workspace();
};

const atPath = (request: Request, path: string) => {
  const url = new URL(request.url);
  return url.pathname === path
    ? request
    : new Request(new URL(`${path}${url.search}`, url), request);
};

export const routeLedger =
  (config: LedgerApiConfigShape, handle: Handler) =>
  (request: Request): Promise<Response> | undefined =>
    LedgerTarget.$match(targetOf(config, new URL(request.url)), {
      Ledger: ({ path }) => handle(atPath(request, path)),
      Retired: () => Promise.resolve(new Response(null, { status: 404 })),
      Workspace: () => undefined,
    });
