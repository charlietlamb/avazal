import { Data, Effect } from "effect";

export class AvazalFailed extends Data.TaggedError("AvazalFailed")<{
  readonly reason: string;
}> {}

export interface AvazalClient {
  readonly fetch: (url: string, init?: RequestInit) => Promise<Response>;
  readonly origin: string;
}

const UNAUTHORIZED = 401;

const statusReason = (status: number) =>
  status === UNAUTHORIZED ? "avazal_signed_out" : `avazal_${status}`;

export const avazalRequest = (
  client: AvazalClient,
  path: string,
  init?: RequestInit
) =>
  Effect.tryPromise({
    try: () =>
      client.fetch(`${client.origin}${path}`, {
        credentials: "include",
        cache: "no-store",
        ...init,
      }),
    catch: () => new AvazalFailed({ reason: "avazal_unreachable" }),
  }).pipe(
    Effect.filterOrFail(
      (response) => response.ok,
      (response) => new AvazalFailed({ reason: statusReason(response.status) })
    ),
    Effect.flatMap((response) =>
      Effect.tryPromise({
        try: (): Promise<unknown> => response.json(),
        catch: () => new AvazalFailed({ reason: "avazal_invalid_json" }),
      })
    )
  );
