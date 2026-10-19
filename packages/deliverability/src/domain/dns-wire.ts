const RECORD_TYPES = { a: 1, mx: 15, txt: 16, aaaa: 28 } as const;
export type WireType = keyof typeof RECORD_TYPES;

const CLASS_IN = 1;
const RECURSION_DESIRED = 0x01_00;
const TRUNCATED_BIT = 0x02_00;
const RCODE_SPAN = 0x00_10;
const NXDOMAIN = 3;
const NOERROR = 0;
const POINTER = 0xc0;
const POINTER_BASE = 0xc0_00;

const hasBit = (value: number, bit: number) =>
  Math.floor(value / bit) % 2 === 1;
const MAX_POINTER_HOPS = 32;
const TRAILING_DOT = /\.$/;

export const encodeQuery = (id: number, host: string, type: WireType) => {
  const labels = host
    .replace(TRAILING_DOT, "")
    .split(".")
    .filter(Boolean)
    .map((label) => Buffer.from(label, "ascii"));
  const name = Buffer.concat([
    ...labels.flatMap((label) => [Buffer.from([label.length]), label]),
    Buffer.from([0]),
  ]);
  const header = Buffer.alloc(12);
  header.writeUInt16BE(id, 0);
  header.writeUInt16BE(RECURSION_DESIRED, 2);
  header.writeUInt16BE(1, 4);
  const question = Buffer.alloc(4);
  question.writeUInt16BE(RECORD_TYPES[type], 0);
  question.writeUInt16BE(CLASS_IN, 2);
  return Buffer.concat([header, name, question]);
};

const readName = (message: Buffer, start: number) => {
  const labels: string[] = [];
  let offset = start;
  let end: number | undefined;
  for (let hops = 0; hops < MAX_POINTER_HOPS; hops += 1) {
    const length = message.readUInt8(offset);
    if (length >= POINTER) {
      end ??= offset + 2;
      offset = message.readUInt16BE(offset) - POINTER_BASE;
      continue;
    }
    if (length === 0) {
      return { name: labels.join("."), next: end ?? offset + 1 };
    }
    labels.push(message.toString("ascii", offset + 1, offset + 1 + length));
    offset += 1 + length;
  }
  throw new Error("name pointer loop");
};

const readTxt = (message: Buffer, start: number, length: number) => {
  const chunks: string[] = [];
  let offset = start;
  while (offset < start + length) {
    const size = message.readUInt8(offset);
    chunks.push(message.toString("utf8", offset + 1, offset + 1 + size));
    offset += 1 + size;
  }
  return chunks.join("");
};

const readAddress = (message: Buffer, start: number, length: number) =>
  length === 4
    ? [...message.subarray(start, start + 4)].join(".")
    : Array.from({ length: 8 }, (_, index) =>
        message.readUInt16BE(start + index * 2).toString(16)
      ).join(":");

const READERS: Record<
  WireType,
  (message: Buffer, start: number, length: number) => string
> = {
  txt: readTxt,
  mx: (message, start) => readName(message, start + 2).name,
  a: readAddress,
  aaaa: readAddress,
};

export type WireAnswer =
  | { readonly _tag: "Records"; readonly values: readonly string[] }
  | { readonly _tag: "Truncated" }
  | { readonly _tag: "Failed"; readonly rcode: number };

export const decodeAnswer = (
  message: Buffer,
  id: number,
  type: WireType
): WireAnswer => {
  if (message.readUInt16BE(0) !== id) {
    return { _tag: "Failed", rcode: -1 };
  }
  const flags = message.readUInt16BE(2);
  if (hasBit(flags, TRUNCATED_BIT)) {
    return { _tag: "Truncated" };
  }
  const rcode = flags % RCODE_SPAN;
  if (rcode === NXDOMAIN) {
    return { _tag: "Records", values: [] };
  }
  if (rcode !== NOERROR) {
    return { _tag: "Failed", rcode };
  }
  const questions = message.readUInt16BE(4);
  const answers = message.readUInt16BE(6);
  let offset = 12;
  for (let index = 0; index < questions; index += 1) {
    offset = readName(message, offset).next + 4;
  }
  const values: string[] = [];
  for (let index = 0; index < answers; index += 1) {
    offset = readName(message, offset).next;
    const recordType = message.readUInt16BE(offset);
    const length = message.readUInt16BE(offset + 8);
    const data = offset + 10;
    if (recordType === RECORD_TYPES[type]) {
      values.push(READERS[type](message, data, length));
    }
    offset = data + length;
  }
  return { _tag: "Records", values };
};
