import { Either, Schema } from "effect";
import { ExportRow, isSlackTs } from "./row";
import type { Scrubber } from "./scrub";

const PERSON = /^person-[0-9a-f]{8}$/u;
const CHANNEL = /^channel-[0-9a-f]{8}$/u;
const decode = Schema.decodeUnknownEither(Schema.parseJson(ExportRow));

const problemsOf = (line: string, { leaksIn }: Pick<Scrubber, "leaksIn">) => {
  const row = decode(line);
  if (Either.isLeft(row)) {
    return ["malformed"];
  }
  const { author, channel, text, thread_ts, ts } = row.right;
  return [
    ...(PERSON.test(author) ? [] : ["author"]),
    ...(CHANNEL.test(channel) ? [] : ["channel"]),
    ...(isSlackTs(ts) && (thread_ts === null || isSlackTs(thread_ts))
      ? []
      : ["ts"]),
    ...leaksIn(text),
  ];
};

export const verifyExport = (
  content: string,
  scrubber: Pick<Scrubber, "leaksIn">
) => {
  const lines: Record<string, number> = {};
  for (const line of content.split("\n")) {
    if (line === "") {
      continue;
    }
    for (const problem of new Set(problemsOf(line, scrubber))) {
      lines[problem] = (lines[problem] ?? 0) + 1;
    }
  }
  return lines;
};
