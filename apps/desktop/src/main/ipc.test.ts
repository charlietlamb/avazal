import { describe, expect, test } from "bun:test";
import {
  DESKTOP_ORIGIN,
  desktopCallChannel,
  desktopChannel,
  desktopReadChannel,
} from "@avazal/schema/desktop/bridge";
import { DesktopCall, DesktopInvoke } from "@avazal/schema/desktop/desktop";
import { Arbitrary, FastCheck, ParseResult, Schema } from "effect";
import { callListeners, invokeListeners, readListeners } from "./ipc";

const received: unknown[] = [];
const record = (input: unknown) => {
  received.push(input);
};

const registered = new Map([
  ...invokeListeners(
    Object.fromEntries(
      Object.keys(DesktopInvoke).map((channel) => [channel, record])
    ) as unknown as Parameters<typeof invokeListeners>[0]
  ),
  ...callListeners({
    slackRequest: (input) => {
      record(input);
      return Promise.resolve(null);
    },
    localMcp: () => Promise.reject(new Error("unused")),
  }),
  ...readListeners({
    deviceCacheKey: async () => "key",
    resumedUpdate: async () => false,
    webUrl: async () => "https://www.avazal.com",
  }),
]);

const fromApp = { senderFrame: { url: `${DESKTOP_ORIGIN}/chat` } };
const sender = FastCheck.oneof(
  FastCheck.constant({ senderFrame: null }),
  FastCheck.record({
    senderFrame: FastCheck.record({
      url: FastCheck.oneof(
        FastCheck.webUrl(),
        FastCheck.string(),
        FastCheck.constantFrom(
          "app://avazal.evil",
          "app://avazalx/",
          "file:///etc/passwd",
          "https://app.slack.com/client"
        )
      ),
    }),
  })
);
const channels = [
  ...Object.keys(DesktopInvoke).map(desktopChannel),
  ...Object.keys(DesktopCall).map(desktopCallChannel),
  ...Object.keys({
    deviceCacheKey: null,
    resumedUpdate: null,
    webUrl: null,
  }).map(desktopReadChannel),
];

const settle = async (run: () => unknown) => {
  try {
    await run();
    return null;
  } catch (error) {
    return error;
  }
};

describe("desktop IPC", () => {
  test("registers every channel", () => {
    expect([...registered.keys()].toSorted()).toEqual(channels.toSorted());
  });

  test("refuses every sender outside the app", async () => {
    await FastCheck.assert(
      FastCheck.asyncProperty(
        FastCheck.constantFrom(...channels),
        sender,
        FastCheck.anything(),
        async (channel, event, input) => {
          received.length = 0;
          const error = await settle(() =>
            registered.get(channel)?.(event, input)
          );
          expect(String(error)).toContain("from outside the app");
          expect(received).toEqual([]);
        }
      ),
      { numRuns: 1500, seed: 11 }
    );
  });

  test("hands handlers decoded input or rejects with a parse error", async () => {
    await FastCheck.assert(
      FastCheck.asyncProperty(
        FastCheck.constantFrom(
          ...Object.keys(DesktopInvoke).map(desktopChannel),
          desktopCallChannel("slackRequest")
        ),
        FastCheck.anything({ withNullPrototype: true, withMap: true }),
        async (channel, input) => {
          received.length = 0;
          const error = await settle(() =>
            registered.get(channel)?.(fromApp, input)
          );
          if (error === null) {
            expect(received).toHaveLength(1);
          } else {
            expect(ParseResult.isParseError(error)).toBe(true);
            expect(received).toEqual([]);
          }
        }
      ),
      { numRuns: 3000, seed: 23 }
    );
  });

  test("accepts every well-formed invoke", async () => {
    for (const [channel, schema] of Object.entries(DesktopInvoke)) {
      const encode = Schema.encodeSync(schema as Schema.Schema<unknown>);
      await FastCheck.assert(
        FastCheck.asyncProperty(
          Arbitrary.make(schema as Schema.Schema<unknown>),
          async (value) => {
            received.length = 0;
            await registered.get(desktopChannel(channel))?.(
              fromApp,
              encode(value)
            );
            expect(received).toHaveLength(1);
          }
        ),
        { numRuns: 50, seed: 5 }
      );
    }
  });
});
