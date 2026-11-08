import { describe, expect, test } from "bun:test";
import { decodeAnswer, encodeQuery } from "../../src/domain/dns/dns-wire";

const response = (
  query: Buffer,
  flags: number,
  answers: readonly { readonly type: number; readonly data: Buffer }[]
) => {
  const header = Buffer.from(query.subarray(0, 12));
  header.writeUInt16BE(flags, 2);
  header.writeUInt16BE(answers.length, 6);
  const records = answers.map(({ type, data }) => {
    const fixed = Buffer.alloc(12);
    fixed.writeUInt16BE(0xc0_0c, 0);
    fixed.writeUInt16BE(type, 2);
    fixed.writeUInt16BE(1, 4);
    fixed.writeUInt32BE(300, 6);
    fixed.writeUInt16BE(data.length, 10);
    return Buffer.concat([fixed, data]);
  });
  return Buffer.concat([header, query.subarray(12), ...records]);
};

const strings = (...parts: string[]) =>
  Buffer.concat(
    parts.flatMap((part) => [Buffer.from([part.length]), Buffer.from(part)])
  );

describe("DNS wire format", () => {
  test("encodes a recursive TXT question", () => {
    expect(encodeQuery(0x12_34, "fund.example.", "txt").toString("hex")).toBe(
      "1234010000010000000000000466756e64076578616d706c650000100001"
    );
  });

  test("joins the character strings of one TXT record and keeps records apart", () => {
    const query = encodeQuery(7, "google._domainkey.fund.example", "txt");
    const message = response(query, 0x81_80, [
      { type: 16, data: strings("v=DKIM1; k=rsa; p=AAAA", "BBBB", "CCCC") },
      { type: 16, data: strings("google-site-verification=x") },
      { type: 5, data: Buffer.from([0xc0, 0x0c]) },
    ]);
    expect(decodeAnswer(message, 7, "txt")).toEqual({
      _tag: "Records",
      values: ["v=DKIM1; k=rsa; p=AAAABBBBCCCC", "google-site-verification=x"],
    });
  });

  test("reads compressed MX exchanges and addresses", () => {
    const query = encodeQuery(9, "fund.example", "mx");
    const exchange = Buffer.concat([
      Buffer.from([0, 10]),
      strings("aspmx"),
      Buffer.from([0xc0, 0x0c]),
    ]);
    expect(
      decodeAnswer(
        response(query, 0x81_80, [{ type: 15, data: exchange }]),
        9,
        "mx"
      )
    ).toEqual({ _tag: "Records", values: ["aspmx.fund.example"] });
    const a = encodeQuery(3, "fund.example", "a");
    expect(
      decodeAnswer(
        response(a, 0x81_80, [
          { type: 1, data: Buffer.from([93, 184, 216, 34]) },
        ]),
        3,
        "a"
      )
    ).toEqual({ _tag: "Records", values: ["93.184.216.34"] });
  });

  test("NXDOMAIN is empty, SERVFAIL fails, TC asks for TCP, a stray id fails", () => {
    const query = encodeQuery(5, "gone.example", "txt");
    expect(decodeAnswer(response(query, 0x81_83, []), 5, "txt")).toEqual({
      _tag: "Records",
      values: [],
    });
    expect(decodeAnswer(response(query, 0x81_82, []), 5, "txt")).toEqual({
      _tag: "Failed",
      rcode: 2,
    });
    expect(decodeAnswer(response(query, 0x83_80, []), 5, "txt")).toEqual({
      _tag: "Truncated",
    });
    expect(decodeAnswer(response(query, 0x81_80, []), 6, "txt")).toEqual({
      _tag: "Failed",
      rcode: -1,
    });
  });
});
