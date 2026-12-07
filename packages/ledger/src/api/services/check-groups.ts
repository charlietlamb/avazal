import { Option, Schema } from "effect";

const CheckEvent = Schema.Struct({
  type: Schema.Literal(
    "github.check_suite.completed",
    "github.check_run.completed"
  ),
  data: Schema.Struct({ sha: Schema.String }),
});

const decodeCheck = Schema.decodeUnknownOption(CheckEvent);

export const checkedCommit = (event: unknown) =>
  Option.getOrUndefined(Option.map(decodeCheck(event), ({ data }) => data.sha));

export const tailStart = (
  events: readonly unknown[],
  head: number,
  start: number
) => {
  const cut = new Set(
    events.slice(head, start).flatMap((event) => checkedCommit(event) ?? [])
  );
  const last = events.findLastIndex(
    (event, index) => index >= start && cut.has(checkedCommit(event) ?? "")
  );
  return last + 1 < events.length ? Math.max(start, last + 1) : start;
};
