import { describe, expect, test } from "bun:test";
import { Probability, SenderOverride, StoredTab } from "@avazal/schema/mail/ai";
import { Arbitrary, FastCheck } from "effect";
import {
  AUTOMATED_AT_MOST,
  NEEDS_REPLY_THRESHOLD,
  storedTab,
  threadTab,
} from "../../src/domain/labels/tabs";

const probability = Arbitrary.make(Probability);
const override = Arbitrary.make(SenderOverride);
const storedTabValue = Arbitrary.make(StoredTab);
const instant = FastCheck.date({
  min: new Date("2020-01-01T00:00:00.000Z"),
  max: new Date("2030-01-01T00:00:00.000Z"),
  noInvalidDate: true,
});

const storedInput = FastCheck.record({
  override: FastCheck.option(override, { nil: null }),
  automated: FastCheck.boolean(),
  deliveryReport: FastCheck.constant(false),
  fromPerson: FastCheck.option(probability, { nil: null }),
  needsReply: FastCheck.option(probability, { nil: null }),
});

const threadInput = FastCheck.record({
  override: FastCheck.option(override, { nil: null }),
  ownerSentLastAt: FastCheck.option(instant, { nil: null }),
  latestInboundTab: FastCheck.option(storedTabValue, { nil: null }),
  now: instant,
});

describe("tab properties", () => {
  test("an override always wins for the stored tab", () => {
    FastCheck.assert(
      FastCheck.property(storedInput, override, (input, chosen) => {
        const expected = chosen._tag === "Move" ? chosen.tab : "updates";
        expect(storedTab({ ...input, override: chosen })).toBe(expected);
      })
    );
  });

  test("an override always wins for the thread tab", () => {
    FastCheck.assert(
      FastCheck.property(threadInput, override, (input, chosen) => {
        const expected = chosen._tag === "Move" ? chosen.tab : null;
        expect(threadTab({ ...input, override: chosen })).toBe(expected);
      })
    );
  });

  test("uncertain mail is never hidden and only updates when from_person <= 0.3", () => {
    FastCheck.assert(
      FastCheck.property(probability, probability, (fromPerson, needsReply) => {
        const uncertain =
          needsReply < NEEDS_REPLY_THRESHOLD || fromPerson > AUTOMATED_AT_MOST;
        FastCheck.pre(uncertain);
        const tab = storedTab({
          override: null,
          automated: false,
          deliveryReport: false,
          fromPerson,
          needsReply,
        });
        expect(
          threadTab({
            override: null,
            ownerSentLastAt: null,
            latestInboundTab: tab,
            now: new Date(0),
          })
        ).not.toBeNull();
        expect(tab === "updates").toBe(fromPerson <= AUTOMATED_AT_MOST);
      })
    );
  });

  test("a thread leaves every tab only through a SkipInbox override", () => {
    FastCheck.assert(
      FastCheck.property(threadInput, (input) => {
        expect(threadTab(input) === null).toBe(
          input.override?._tag === "SkipInbox"
        );
      })
    );
  });
});
