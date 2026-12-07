import type { LedgerApiConfigShape } from "./config";

type Handler = (request: Request) => Promise<Response>;

const servesLedger = (
  { mount, resourceMetadataPath }: LedgerApiConfigShape,
  { pathname }: URL
) =>
  pathname === mount ||
  pathname.startsWith(`${mount}/`) ||
  pathname === resourceMetadataPath;

export const routeLedger =
  (config: LedgerApiConfigShape, handle: Handler) =>
  (request: Request): Promise<Response> | undefined =>
    servesLedger(config, new URL(request.url)) ? handle(request) : undefined;
