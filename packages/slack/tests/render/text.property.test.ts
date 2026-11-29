import { test } from "bun:test";
import { assertProperty } from "@avazal/testing/property/runs";
import {
  hasLoneSurrogate,
  hasSlackControl,
  hostileText,
  isGraphemePrefix,
  oversizedText,
} from "@avazal/testing/property/strings";
import { FastCheck } from "effect";
import { clip, mrkdwn } from "../../src/render/text";

const TRAILING_ELLIPSIS = /…$/;
const anyText = FastCheck.oneof(hostileText(), oversizedText(3001));

test("UX-01/UX-02: clipped text fits, keeps whole graphemes and has no lone surrogate", () => {
  assertProperty(
    FastCheck.property(
      anyText,
      FastCheck.integer({ min: 2, max: 3000 }),
      (text, max) => {
        const clipped = clip(text, max);
        return (
          clipped.length <= max &&
          !hasLoneSurrogate(clipped) &&
          isGraphemePrefix(text, clipped.replace(TRAILING_ELLIPSIS, ""))
        );
      }
    )
  );
});

test("UX-04/LK-18: section text never exceeds 3,000 and no control sequence survives", () => {
  assertProperty(
    FastCheck.property(anyText, (text) => {
      const block = mrkdwn(text, 3000);
      return block.text.length <= 3000 && !hasSlackControl(block.text);
    })
  );
});
