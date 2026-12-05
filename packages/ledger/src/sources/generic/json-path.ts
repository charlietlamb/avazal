import { Option } from "effect";
import type { JsonPath } from "./mapping";

const STEP = /\.([A-Za-z0-9_-]+)|\[(\d+)\]/g;
const ROOT = "$root";
const PLACEHOLDER = /\{(\$[^}]*)\}/g;

export interface Scope {
  readonly item: unknown;
  readonly root: unknown;
}

const child = (value: unknown, key: string): unknown =>
  typeof value === "object" && value !== null && Object.hasOwn(value, key)
    ? (value as Record<string, unknown>)[key]
    : undefined;

export const read = (path: JsonPath, scope: Scope): Option.Option<unknown> => {
  const start = path.startsWith(ROOT) ? scope.root : scope.item;
  const steps = path.slice(path.startsWith(ROOT) ? ROOT.length : 1);
  const found = Array.from(steps.matchAll(STEP)).reduce<unknown>(
    (value, [, key, index]) => child(value, key ?? index ?? ""),
    start
  );
  return Option.fromNullable(found);
};

const scalar = (value: unknown): Option.Option<string> =>
  typeof value === "string" ||
  typeof value === "number" ||
  typeof value === "boolean"
    ? Option.some(String(value))
    : Option.none();

export const readText = (path: JsonPath, scope: Scope) =>
  Option.flatMap(read(path, scope), scalar);

export const render = (
  template: string,
  scope: Scope
): Option.Option<string> => {
  const parts = template.split(PLACEHOLDER);
  return Option.map(
    Option.all(
      parts.map((part, index) =>
        index % 2 === 0 ? Option.some(part) : readText(part as JsonPath, scope)
      )
    ),
    (rendered) => rendered.join("")
  );
};
