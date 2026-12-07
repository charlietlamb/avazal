import pg from "pg";

export interface Probed {
  readonly ms: number;
  readonly text: string;
  readonly values: readonly unknown[];
}

const CONTROL = /^(begin|commit|rollback|select set_config)/i;
let recorded: Probed[] | undefined;

const original = pg.Client.prototype.query as (...args: unknown[]) => unknown;
pg.Client.prototype.query = function probe(
  this: pg.Client,
  ...args: unknown[]
) {
  const log = recorded;
  const [config, second] = args as [
    string | { text: string; values?: unknown[] },
    unknown,
  ];
  const text = typeof config === "string" ? config : config.text;
  if (!log || CONTROL.test(text.trim())) {
    return original.apply(this, args);
  }
  const values =
    (typeof config === "string" ? undefined : config.values) ??
    (Array.isArray(second) ? second : []);
  const began = performance.now();
  const done = () => log.push({ text, values, ms: performance.now() - began });
  const last = args.at(-1);
  if (typeof last === "function") {
    return original.apply(this, [
      ...args.slice(0, -1),
      (...results: unknown[]) => {
        done();
        return last(...results);
      },
    ]);
  }
  const result = original.apply(this, args);
  if (result instanceof Promise) {
    result.then(done, () => undefined);
  }
  return result;
} as typeof pg.Client.prototype.query;

export const probeQueries = async <A>(run: () => Promise<A>) => {
  const log: Probed[] = [];
  recorded = log;
  try {
    const value = await run();
    return { value, queries: log };
  } finally {
    recorded = undefined;
  }
};
