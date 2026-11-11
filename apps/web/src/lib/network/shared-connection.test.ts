import { describe, expect, test } from "bun:test";
import { shareConnection } from "@/lib/network/shared-connection";

describe("shared connection", () => {
  test("opens once per key and closes after the last release", () => {
    let opened = 0;
    let closed = 0;
    const connect = () => {
      opened += 1;
      return () => {
        closed += 1;
      };
    };
    const first = shareConnection("a", connect);
    const second = shareConnection("a", connect);
    const other = shareConnection("b", connect);
    expect(opened).toBe(2);
    first();
    first();
    expect(closed).toBe(0);
    second();
    expect(closed).toBe(1);
    shareConnection("a", connect)();
    expect(opened).toBe(3);
    other();
    expect(closed).toBe(3);
  });
});
