import { ErrorResponseSchema } from "@avazal/schema/api/api";
import { json } from "./json";

export type Fetch = (request: Request) => Promise<Response>;

const ALWAYS_SERVED: ReadonlySet<string> = new Set([
  "/healthz",
  "/healthz/deep",
  "/v1/health",
]);

export const isAlwaysServed = (request: Request) =>
  ALWAYS_SERVED.has(new URL(request.url).pathname);

export const serverBusy = () =>
  json(ErrorResponseSchema, { error: "Server busy" }, { status: 503 });
