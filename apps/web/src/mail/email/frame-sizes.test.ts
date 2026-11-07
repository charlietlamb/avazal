import { describe, expect, test } from "bun:test";
import {
  cachedFrameSize,
  estimateBodyHeight,
  framedWidth,
  frameLayout,
  rememberFrameSize,
} from "@/mail/email/frame-sizes";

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
    const size = {
      height: 840,
      naturalWidth: 600,
      layoutWidth: 640,
      zoom: 0.9,
    };
    rememberFrameSize("mmsg_1:blocked", 612.4, size);
    expect(cachedFrameSize("mmsg_1:blocked", 612)).toEqual(size);
  });

  test("misses for another body version or width", () => {
    rememberFrameSize("mmsg_2:blocked", 612, {
      height: 300,
      naturalWidth: 0,
      layoutWidth: 612,
      zoom: 1,
    });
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

describe("frameLayout", () => {
  test.each([
    ["fits already", 600, 700, 640, { layoutWidth: 700, zoom: 1 }],
    [
      "lays a newsletter out at desktop width and shrinks it to the frame",
      600,
      564,
      640,
      { layoutWidth: 640, zoom: 0.881_25 },
    ],
    [
      "stops at three quarters and leaves the rest to scroll",
      2000,
      564,
      640,
      { layoutWidth: 752, zoom: 0.75 },
    ],
    [
      "lets simple mail flow at the column width",
      300,
      612,
      0,
      { layoutWidth: 612, zoom: 1 },
    ],
  ])("%s", (_, natural, frame, minimum, expected) => {
    expect(frameLayout(natural, frame, minimum)).toEqual(expected);
  });
});
