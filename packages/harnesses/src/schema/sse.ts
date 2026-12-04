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
      event = value || "message";
    } else if (field === "id") {
      id = value;
    } else if (field === "data") {
      data.push(value);
    }
  }
  return data.length === 0 ? null : { event, id, data: data.join("\n") };
};

interface Pending {
  readonly carriage: boolean;
  readonly newline: boolean;
  readonly text: string;
}

const LINE_END = /\r\n?/g;

const split = (
  { carriage, newline, text }: Pending,
  chunk: string
): readonly [Pending, readonly string[]] => {
  const raw = carriage && chunk.startsWith("\n") ? chunk.slice(1) : chunk;
  const fresh = raw.replace(LINE_END, "\n");
  const lead = newline ? "\n" : "";
  const first = (lead + fresh).indexOf("\n\n");
  const next = {
    carriage: raw.endsWith("\r"),
    newline: fresh === "" ? newline : fresh.endsWith("\n"),
  };
  if (first === -1) {
    return [{ ...next, text: text + fresh }, []] as const;
  }
  const all = text + fresh;
  const blocks: string[] = [];
  let start = 0;
  let end = text.length - lead.length + first;
  while (end !== -1) {
    blocks.push(all.slice(start, end));
    start = end + 2;
    end = all.indexOf("\n\n", start);
  }
  const rest = all.slice(start);
  return [
    { ...next, newline: rest !== "" && next.newline, text: rest },
    blocks,
  ] as const;
};

export const sseBlocks = <E, R>(
  bytes: Stream.Stream<Uint8Array, E, R>
): Stream.Stream<string, E, R> =>
  bytes.pipe(
    Stream.decodeText(),
    Stream.mapAccum({ carriage: false, newline: false, text: "" }, split),
    Stream.flattenIterables
  );
