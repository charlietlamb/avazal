import fc from "fast-check";
import events from "../fixtures/events.json";

const FIXTURES = Object.values(events) as unknown[];

const weirdText = fc.oneof(
  fc.string({ unit: "grapheme" }),
  fc.string({ unit: "binary" }),
  fc.constantFrom(
    "",
    " ",
    "​",
    "‮مرحبا",
    "👩‍👩‍👧‍👦",
    "0",
    "-1",
    "1e400",
    "NaN",
    "1792910000.",
    ".000100",
    "99999999999999999999.999999",
    "<@U1|<#C1>>",
    "&lt;&amp;&gt;",
    "__proto__",
    "constructor",
    "toString"
  )
);

export const weirdValue: fc.Arbitrary<unknown> = fc.oneof(
  weirdText,
  fc.jsonValue({ maxDepth: 3 }),
  fc.constantFrom(
    null,
    true,
    0,
    -0,
    Number.MAX_SAFE_INTEGER,
    1e308,
    -1e308,
    -8_640_000_000_000.001,
    [],
    {}
  ),
  fc.array(weirdText, { maxLength: 5 })
);

const paths = (value: unknown, prefix: readonly string[] = []): string[][] =>
  value !== null && typeof value === "object"
    ? Object.entries(value).flatMap(([key, child]) => [
        [...prefix, key],
        ...paths(child, [...prefix, key]),
      ])
    : [];

const replaceAt = (
  value: unknown,
  path: readonly string[],
  next: unknown
): unknown => {
  const [head, ...rest] = path;
  if (head === undefined || value === null || typeof value !== "object") {
    return next;
  }
  if (Array.isArray(value)) {
    return value.map((item, index) =>
      index === Number(head) ? replaceAt(item, rest, next) : item
    );
  }
  const { [head]: child, ...others } = value as Record<string, unknown>;
  const replaced = replaceAt(child, rest, next);
  return replaced === undefined ? others : { ...others, [head]: replaced };
};

export const mutatedEvent = fc
  .constantFrom(...FIXTURES)
  .chain((event) =>
    fc
      .array(
        fc.tuple(
          fc.constantFrom(...paths(event)),
          fc.option(weirdValue, { nil: undefined })
        ),
        { minLength: 1, maxLength: 4 }
      )
      .map((edits) =>
        edits.reduce<unknown>(
          (current, [path, next]) => replaceAt(current, path, next),
          event
        )
      )
  );

export const callbackOf = (
  event: unknown,
  { teamId = "T1", eventId = "Ev1" } = {}
) => ({
  type: "event_callback",
  team_id: teamId,
  event_id: eventId,
  event_time: 1,
  authorizations: [{ user_id: "U1" }],
  event,
});

export const FUZZ_SEED = 20_261_129;
