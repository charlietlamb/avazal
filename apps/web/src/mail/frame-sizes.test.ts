import { describe, expect, test } from "bun:test";
import {
  cachedFrameSize,
  estimateBodyHeight,
  fitZoom,
  framedWidth,
  rememberFrameSize,
} from "@/mail/frame-sizes";

describe("estimateBodyHeight", () => {
  test("gives a short note three lines", () => {
    expect(estimateBodyHeight("Thanks!")).toBe(66);
  });

  test("wraps long paragraphs at the reading width", () => {
    expect(estimateBodyHeight("a".repeat(430), 640)).toBe(110);
  });

  test("counts every line break", () => {
    expect(estimateBodyHeight("one\ntwo\nthree\nfour")).toBe(88);
  });

  test("caps very long mail", () => {
    expect(estimateBodyHeight("line\n".repeat(400))).toBe(1200);
  });
});

describe("frame size cache", () => {
  test("returns the height measured for the same body at the same width", () => {
    rememberFrameSize("mmsg_1:blocked", 612.4, {
      height: 840,
      naturalWidth: 600,
    });
    expect(cachedFrameSize("mmsg_1:blocked", 612)).toEqual({
      height: 840,
      naturalWidth: 600,
    });
  });

  test("misses for another body version or width", () => {
    rememberFrameSize("mmsg_2:blocked", 612, { height: 300, naturalWidth: 0 });
    expect(cachedFrameSize("mmsg_2:images", 612)).toBeNull();
    expect(cachedFrameSize("mmsg_2:blocked", 480)).toBeNull();
  });
});

describe("framedWidth", () => {
  test("keeps paper at least its minimum width", () => {
    expect(framedWidth(900, 320, 640, 0)).toBe(640);
  });

  test("never exceeds the column", () => {
    expect(framedWidth(500, 720, 640, 0)).toBe(500);
  });

  test("grows to fit wide newsletters", () => {
    expect(framedWidth(900, 720, 640, 0)).toBe(720);
  });

  test("leaves room for the paper padding inside a narrow column", () => {
    expect(framedWidth(600, 720, 640, 24)).toBe(552);
  });
});

describe("fitZoom", () => {
  test.each([
    ["fits already", 600, 640, 1],
    ["shrinks a 600px email into a 564px frame", 600, 564, 0.94],
    ["stops at three quarters and scrolls the rest", 2000, 564, 0.75],
    ["leaves an unmeasured frame alone", 600, 0, 1],
  ])("%s", (_, natural, width, expected) => {
    expect(fitZoom(natural, width)).toBe(expected);
  });
});
