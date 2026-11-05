import { apiError } from "./api-error";
import type { FakeState } from "./fake-state";

export interface RouteContext {
  readonly now: number;
  readonly params: readonly string[];
  readonly request: Request;
  readonly state: FakeState;
  readonly url: URL;
}

export interface Route {
  readonly method: "GET" | "POST";
  readonly pattern: RegExp;
  readonly run: (context: RouteContext) => Response | Promise<Response>;
}

export const invalidJson = () =>
  apiError(400, "INVALID_ARGUMENT", "Invalid JSON payload received.");
