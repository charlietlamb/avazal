import { Effect } from "effect";

export interface Sent {
  readonly ms: number;
  readonly status: number;
  readonly text: string;
}

export const makeTransport =
  (base: string, key: string) =>
  (path: string, body: object, headers: Record<string, string> = {}) =>
    Effect.promise(async (): Promise<Sent> => {
      const began = performance.now();
      const response = await fetch(`${base}${path}`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${key}`,
          "user-agent": "avazal-ledger-bench",
          ...headers,
        },
        body: JSON.stringify(body),
      });
      const text = await response.text();
      return { status: response.status, text, ms: performance.now() - began };
    });

export type Transport = ReturnType<typeof makeTransport>;
