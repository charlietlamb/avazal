import { Effect } from "effect";

export interface Sent {
  readonly ms: number;
  readonly status: number;
  readonly text: string;
}

export interface Credentials {
  readonly cookie?: string;
  readonly key: string;
}

export interface Options {
  readonly anonymous?: boolean;
  readonly headers?: Record<string, string>;
  readonly session?: boolean;
}

export const makeTransport =
  (base: string, { cookie, key }: Credentials) =>
  (path: string, body: object, { anonymous, headers, session }: Options = {}) =>
    Effect.promise(async (signal): Promise<Sent> => {
      const credentials: Record<string, string> =
        session && cookie ? { cookie } : { authorization: `Bearer ${key}` };
      const began = performance.now();
      const response = await fetch(`${base}${path}`, {
        method: "POST",
        signal,
        headers: {
          "content-type": "application/json",
          "user-agent": "avazal-ledger-bench",
          ...(!anonymous && credentials),
          ...headers,
        },
        body: JSON.stringify(body),
      });
      const text = await response.text();
      return { status: response.status, text, ms: performance.now() - began };
    });

export type Transport = ReturnType<typeof makeTransport>;
