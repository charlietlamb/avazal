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
  readonly headers?: Record<string, string>;
  readonly session?: boolean;
}

export const makeTransport =
  (base: string, { cookie, key }: Credentials) =>
  (path: string, body: object, { headers, session }: Options = {}) =>
    Effect.promise(async (): Promise<Sent> => {
      const began = performance.now();
      const response = await fetch(`${base}${path}`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "user-agent": "avazal-ledger-bench",
          ...(session && cookie
            ? { cookie }
            : { authorization: `Bearer ${key}` }),
          ...headers,
        },
        body: JSON.stringify(body),
      });
      const text = await response.text();
      return { status: response.status, text, ms: performance.now() - began };
    });

export type Transport = ReturnType<typeof makeTransport>;
