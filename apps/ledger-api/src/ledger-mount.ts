import type { LedgerApiConfigShape } from "./config";

type Handler = (request: Request) => Promise<Response>;

const servesLedger = (
  { legacyHost, mount, resourceMetadataPath }: LedgerApiConfigShape,
  { hostname, pathname }: URL
) =>
  hostname === legacyHost ||
  pathname === mount ||
  pathname.startsWith(`${mount}/`) ||
  pathname === resourceMetadataPath;

export const routeLedger =
  (config: LedgerApiConfigShape, handle: Handler) =>
  (request: Request): Promise<Response> | undefined =>
    servesLedger(config, new URL(request.url)) ? handle(request) : undefined;
