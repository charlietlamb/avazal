import { Data, Either, ParseResult, type Schema } from "effect";

class ContractRequestFailed extends Data.TaggedError("ContractRequestFailed")<{
  readonly message: string;
  readonly status: number;
}> {}

export interface Drift {
  readonly endpoint: string;
  readonly fakeDecodes: string | null;
  readonly onlyFake: readonly string[];
  readonly onlyReal: readonly string[];
  readonly realDecodes: string | null;
}

const keyPaths = (value: unknown, prefix = ""): string[] => {
  if (Array.isArray(value)) {
    return value.length === 0 ? [] : keyPaths(value[0], `${prefix}[]`);
  }
  if (typeof value !== "object" || value === null) {
    return [];
  }
  return Object.entries(value).flatMap(([key, child]) => {
    const path = prefix === "" ? key : `${prefix}.${key}`;
    return [path, ...keyPaths(child, path)];
  });
};

const decodeError = <A, I>(schema: Schema.Schema<A, I>, body: unknown) => {
  const decoded = ParseResult.decodeUnknownEither(schema)(body, {
    onExcessProperty: "ignore",
  });
  return Either.isLeft(decoded)
    ? {
        error: ParseResult.TreeFormatter.formatIssueSync(decoded.left),
        value: null,
      }
    : { error: null, value: decoded.right };
};

export const compare = <A, I>(
  endpoint: string,
  schema: Schema.Schema<A, I>,
  real: unknown,
  fake: unknown
): Drift => {
  const realResult = decodeError(schema, real);
  const fakeResult = decodeError(schema, fake);
  const realKeys = new Set(keyPaths(realResult.value));
  const fakeKeys = new Set(keyPaths(fakeResult.value));
  return {
    endpoint,
    realDecodes: realResult.error,
    fakeDecodes: fakeResult.error,
    onlyReal: [...realKeys].filter((key) => !fakeKeys.has(key)).sort(),
    onlyFake: [...fakeKeys].filter((key) => !realKeys.has(key)).sort(),
  };
};

export const report = (drifts: readonly Drift[]) => {
  for (const drift of drifts) {
    const status =
      drift.realDecodes === null && drift.fakeDecodes === null
        ? "ok"
        : "BROKEN";
    process.stdout.write(`${status} ${drift.endpoint}\n`);
    for (const [label, keys] of [
      ["  real only", drift.onlyReal],
      ["  fake only", drift.onlyFake],
    ] as const) {
      if (keys.length > 0) {
        process.stdout.write(`${label}: ${keys.join(", ")}\n`);
      }
    }
    for (const [label, error] of [
      ["  real fails app schema", drift.realDecodes],
      ["  fake fails app schema", drift.fakeDecodes],
    ] as const) {
      if (error !== null) {
        process.stdout.write(`${label}:\n${error}\n`);
      }
    }
  }
};

export const getJson = async (url: string, token: string): Promise<unknown> => {
  const response = await fetch(url, {
    headers: { authorization: `Bearer ${token}` },
  });
  if (!response.ok) {
    throw new ContractRequestFailed({
      message: `${url} returned ${response.status}: ${await response.text()}`,
      status: response.status,
    });
  }
  return response.json();
};
