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

const localMcpStatus = {
  running: false,
  cli: { command: "avazal", args: [] },
  agents: [],
  clients: [],
};
const callOutput = { ...localMcpStatus, internal: "not sent" };

const registered = new Map([
  ...invokeListeners({
    cancelRead: record,
    openSlack: record,
    prepareSlackSignIn: record,
    turnOffSlackFullSync: record,
    refreshSlackImport: record,
    importSlackHistory: record,
    importSlackThread: record,
    sendSlackTyping: record,
    requestSlackImport: record,
    signIn: record,
    link: record,
    setMenu: record,
    setBadge: record,
    setWindowTheme: record,
    notify: record,
    requestUpdate: record,
    installUpdate: record,
    showDownload: record,
  }),
  ...callListeners({
    slackRequest: (input) => {
      record(input);
      return Promise.resolve(null);
    },
    localMcp: (input) => {
      record(input);
      return Promise.resolve(callOutput);
    },
    signInSlack: (input) => {
      record(input);
      return Promise.resolve("signed_in");
    },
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
          expect(error).toMatchObject({
            _tag: "DesktopSenderBlocked",
            message: expect.stringContaining("from outside the app"),
          });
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
          ...Object.keys(DesktopCall).map(desktopCallChannel)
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

  test("decodes call arguments and encodes the matching result before returning it", async () => {
    received.length = 0;
    const result = await registered.get(desktopCallChannel("localMcp"))?.(
      fromApp,
      { forget: "agent", internal: "not read" }
    );
    expect(received).toEqual([{ forget: "agent" }]);
    expect(result).toEqual(localMcpStatus);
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
