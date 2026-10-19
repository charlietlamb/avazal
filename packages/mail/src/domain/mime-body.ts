const MAX_BODY_LINE = 76;
const NEWLINES = /\r\n|\r|\n/;
const OUTSIDE_7BIT = /[^\x20-\x7e\t]/;
const SPACE = 0x20;
const TAB = 0x09;
const EQUALS = 0x3d;

type TransferEncoding = "7bit" | "quoted-printable";

export interface EncodedBody {
  readonly encoding: TransferEncoding;
  readonly text: string;
}

const hexByte = (byte: number) =>
  `=${byte.toString(16).toUpperCase().padStart(2, "0")}`;

const literal = (byte: number) =>
  (byte >= 33 && byte <= 126 && byte !== EQUALS) ||
  byte === SPACE ||
  byte === TAB;

const quotedLine = (line: string) => {
  const bytes = [...Buffer.from(line)];
  const tokens = bytes.map((byte, index) =>
    literal(byte) &&
    !(index === bytes.length - 1 && (byte === SPACE || byte === TAB))
      ? String.fromCharCode(byte)
      : hexByte(byte)
  );
  const lines: string[] = [];
  let current = "";
  for (const token of tokens) {
    if (current.length + token.length > MAX_BODY_LINE - 1) {
      lines.push(`${current}=`);
      current = "";
    }
    current += token;
  }
  return [...lines, current].join("\r\n");
};

export const encodeBody = (text: string): EncodedBody => {
  const lines = text.split(NEWLINES);
  const quoted = lines.some(
    (line) => line.length > MAX_BODY_LINE || OUTSIDE_7BIT.test(line)
  );
  return quoted
    ? { encoding: "quoted-printable", text: lines.map(quotedLine).join("\r\n") }
    : { encoding: "7bit", text: lines.join("\r\n") };
};
