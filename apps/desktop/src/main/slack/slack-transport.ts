import { Context, type Effect, type Option } from "effect";

export interface SlackResponse {
  readonly json: unknown;
  readonly ok: boolean;
  readonly retryAfterMs: number | null;
  readonly status: number;
}

export class SlackTransport extends Context.Tag(
  "@avazal/desktop/SlackTransport"
)<
  SlackTransport,
  {
    readonly post: (
      method: string,
      body: URLSearchParams
    ) => Effect.Effect<SlackResponse>;
    readonly refresh: (teamId: string) => Effect.Effect<Option.Option<string>>;
    readonly token: (teamId: string) => Effect.Effect<Option.Option<string>>;
  }
>() {}
