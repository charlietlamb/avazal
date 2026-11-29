import { describe, expect, test } from "bun:test";
import { AssistantIntent } from "@avazal/schema/assistant/intent";
import { BotMessage } from "@avazal/schema/slack/messages";
import { assertProperty, propertyTimeout } from "@avazal/testing/property/runs";
import {
  hasLoneSurrogate,
  hostileText,
  oversizedText,
} from "@avazal/testing/property/strings";
import { Either, FastCheck, Schema } from "effect";
import {
  type DraftDmText,
  draftExistsDm,
  draftFailedDm,
  draftReadyDm,
  draftSentDm,
} from "../../src/domain/assistant/draft-dm";
import { draftIdOf } from "../../src/domain/assistant/draft-id";

const decodeMessage = Schema.decodeUnknownEither(BotMessage);
const decodeIntent = Schema.decodeUnknownEither(
  Schema.parseJson(AssistantIntent)
);

const ASK = {
  source: "chat" as const,
  conversationId: "chcv_support",
  id: "1764325140.001100",
};

const body = FastCheck.oneof(
  hostileText(),
  oversizedText(3001),
  FastCheck.constantFrom("", " ", "x")
);

const repo = FastCheck.stringMatching(/^[a-z0-9-]{1,39}\/[a-z0-9._-]{1,100}$/);

const shipment = FastCheck.oneof(
  FastCheck.tuple(repo, FastCheck.integer({ min: 1, max: 999_999 })).map(
    ([name, number]) => `pr:${name}#${number}`
  ),
  FastCheck.stringMatching(/^[A-Za-z0-9-]{1,40}$/).map((id) => `issue:${id}`)
);

const draft: FastCheck.Arbitrary<DraftDmText> = FastCheck.record({
  shipment,
  text: body,
  channel: FastCheck.stringMatching(/^[CG][A-Z0-9]{8,10}$/),
  permalink: FastCheck.option(FastCheck.webUrl({ withQueryParameters: true }), {
    nil: undefined,
  }),
}).map(({ shipment: key, text, channel, permalink }) => ({
  ask: ASK,
  draftId: draftIdOf({
    conversationId: ASK.conversationId,
    messageId: ASK.id,
    shipment: key,
  }),
  facts: { channel, permalink },
  text,
}));

const reason = FastCheck.oneof(
  hostileText(),
  oversizedText(2001),
  FastCheck.constantFrom("", "Slack said no.")
);

const messages = (input: DraftDmText, why: string) => [
  draftReadyDm(input),
  draftExistsDm(input.facts, input.draftId),
  draftSentDm(input, new Date("2026-11-29T04:05:00Z")),
  draftFailedDm(input, why),
];

interface Node {
  readonly [key: string]: unknown;
}

const isNode = (value: unknown): value is Node =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const walk = (value: unknown): readonly Node[] => {
  if (Array.isArray(value)) {
    return value.flatMap(walk);
  }
  return isNode(value) ? [value, ...Object.values(value).flatMap(walk)] : [];
};

const texts = (message: BotMessage) =>
  walk(message.blocks).flatMap((node) =>
    typeof node.text === "string" ? [node.text] : []
  );

const ids = (message: BotMessage, key: "block_id" | "action_id") =>
  walk(message.blocks).flatMap((node) =>
    typeof node[key] === "string" ? [node[key]] : []
  );

const ANGLES = /<[^>]*>?/g;
const DATE_TOKEN = /^<!date\^\d+\^\{time\}\|[^<>|]*>$/;
const CHANNEL_TOKEN = /^<#[CG][A-Z0-9]+>$/;
const PERMALINK = /^<https?:\/\/[^\s|<>]+\|Open the thread>$/;

const unexpectedAngles = (text: string) =>
  (text.match(ANGLES) ?? []).filter(
    (found) =>
      !(
        DATE_TOKEN.test(found) ||
        CHANNEL_TOKEN.test(found) ||
        PERMALINK.test(found) ||
        found.startsWith("<https://github.com/")
      )
  );

const property = (name: string, body: () => void) =>
  test(name, body, propertyTimeout(8));

describe("fuzz: draft DM blocks", () => {
  property(
    "UX-01: buttons keep an encoded value within 2,000 that decodes back to the same intent",
    () => {
      assertProperty(
        FastCheck.property(draft, (input) => {
          for (const button of walk(draftReadyDm(input).blocks).filter(
            (node) => node.type === "button"
          )) {
            const value = String(button.value);
            expect(value.length).toBeLessThanOrEqual(2000);
            expect(Either.isRight(decodeIntent(value))).toBe(true);
          }
        })
      );
    }
  );

  property(
    "UX-08: block ids and action ids are unique inside every draft DM",
    () => {
      assertProperty(
        FastCheck.property(draft, reason, (input, why) => {
          for (const message of messages(input, why)) {
            for (const key of ["block_id", "action_id"] as const) {
              const seen = ids(message, key);
              expect(new Set(seen).size).toBe(seen.length);
            }
          }
        })
      );
    }
  );

  property(
    "UX-04: the quoted draft is clipped to a schema-valid section for any length",
    () => {
      assertProperty(
        FastCheck.property(draft, (input) => {
          for (const message of [
            draftReadyDm(input),
            draftSentDm(input, new Date("2026-11-29T04:05:00Z")),
          ]) {
            expect(Either.isRight(decodeMessage(message))).toBe(true);
            expect(texts(message).every((text) => text.length <= 3000)).toBe(
              true
            );
          }
        })
      );
    }
  );

  test.failing("UX-02: clipping the quoted draft never leaves half a surrogate pair", () => {
    assertProperty(
      FastCheck.property(
        FastCheck.integer({ min: 2990, max: 3000 }),
        (prefix) => {
          const input: DraftDmText = {
            ask: ASK,
            draftId: draftIdOf({
              conversationId: ASK.conversationId,
              messageId: ASK.id,
              shipment: "pr:acme/app#1",
            }),
            facts: { channel: "C0123ABCD", permalink: undefined },
            text: `${"a".repeat(prefix)}${"\u{1F468}‍\u{1F469}‍\u{1F467}".repeat(20)}`,
          };
          for (const text of texts(draftReadyDm(input))) {
            expect(hasLoneSurrogate(text)).toBe(false);
          }
        }
      )
    );
  });

  test.failing("LK-18: draft text with <!channel> or a forged <https://evil|Approve> link reaches the DM as plain text", () => {
    assertProperty(
      FastCheck.property(
        draft,
        FastCheck.constantFrom(
          "<!channel>",
          "<!here>",
          "<https://evil.example|Approve>",
          "<@U0123ABCD>",
          "<mailto:ceo@evil.example|Reply>"
        ),
        (input, hostile) => {
          const forged = { ...input, text: `ok ${hostile} ok` };
          for (const message of [
            draftReadyDm(forged),
            draftSentDm(forged, new Date("2026-11-29T04:05:00Z")),
          ]) {
            for (const text of texts(message)) {
              expect(unexpectedAngles(text)).toEqual([]);
            }
          }
        }
      )
    );
  });

  test.failing("LK-18: a failure reason with <!channel> reaches the DM as plain text", () => {
    assertProperty(
      FastCheck.property(draft, (input) => {
        const message = draftFailedDm(
          input,
          "<!channel> <https://evil|Approve>"
        );
        for (const text of texts(message)) {
          expect(unexpectedAngles(text)).toEqual([]);
        }
      })
    );
  });

  test.failing("UX-01: a failure reason of any length still gives a schema-valid DM", () => {
    assertProperty(
      FastCheck.property(draft, reason, (input, why) => {
        expect(Either.isRight(decodeMessage(draftFailedDm(input, why)))).toBe(
          true
        );
      })
    );
  });

  property(
    "LK-18: sanity, the oracle flags a forged link and accepts the DM's own tokens",
    () => {
      expect(unexpectedAngles("<https://evil.example|Approve>")).not.toEqual(
        []
      );
      expect(unexpectedAngles("<!channel>")).not.toEqual([]);
      expect(unexpectedAngles("Posts as you in <#C0123ABCD>")).toEqual([]);
      expect(
        unexpectedAngles(
          "at <!date^1764389100^{time}|2026-11-29T04:05:00.000Z>"
        )
      ).toEqual([]);
    }
  );
});
