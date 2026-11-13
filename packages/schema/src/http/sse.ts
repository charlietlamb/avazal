import { Stream } from "effect";

export interface SseFrame {
  readonly data: string;
  readonly event: string;
  readonly id: string | null;
}

const LEADING_SPACE = /^ /;

export const parseSse = (block: string): SseFrame | null => {
  let event = "message";
  let id: string | null = null;
  const data: string[] = [];
  for (const line of block.split("\n")) {
    const colon = line.indexOf(":");
    const field = colon === -1 ? line : line.slice(0, colon);
    const value =
      colon === -1 ? "" : line.slice(colon + 1).replace(LEADING_SPACE, "");
    if (field === "event") {
      event = value;
    } else if (field === "id") {
      id = value;
    } else if (field === "data") {
      data.push(value);
    }
  }
  return data.length === 0 ? null : { event, id, data: data.join("\n") };
};

export const sseBlocks = <E, R>(
  bytes: Stream.Stream<Uint8Array, E, R>
): Stream.Stream<string, E, R> =>
  bytes.pipe(
    Stream.decodeText(),
    Stream.mapAccum("", (pending, chunk) => {
      const parts = (pending + chunk).replaceAll("\r\n", "\n").split("\n\n");
      return [parts.pop() ?? "", parts];
    }),
    Stream.flattenIterables
  );
