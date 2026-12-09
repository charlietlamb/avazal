import {
  desktopCallChannel,
  desktopChannel,
  desktopReadChannel,
} from "@avazal/schema/desktop/bridge";
import {
  DesktopCall,
  type DesktopCallInput,
  type DesktopCallOutput,
  type DesktopCallRequest,
  DesktopInvoke,
  DesktopRead,
} from "@avazal/schema/desktop/desktop";
import { Data, Schema } from "effect";
import { ipcMain } from "electron";
import { isAppUrl } from "./security";

interface Sender {
  readonly senderFrame: { readonly url: string } | null;
}
type Listener = (event: Sender, input?: unknown) => Promise<unknown>;
type Listeners = readonly (readonly [string, Listener])[];

class DesktopSenderBlocked extends Data.TaggedError("DesktopSenderBlocked")<{
  readonly message: string;
}> {}

const ownKeys = <T extends object>(record: T) => {
  const keys: Extract<keyof T, string>[] = [];
  for (const key in record) {
    if (Object.hasOwn(record, key)) {
      keys.push(key);
    }
  }
  return keys;
};

const fromApp =
  (kind: string, listener: (input: unknown) => Promise<unknown>): Listener =>
  (event, input) => {
    if (!isAppUrl(event.senderFrame?.url ?? "")) {
      return Promise.reject(
        new DesktopSenderBlocked({
          message: `Blocked a desktop ${kind} from outside the app`,
        })
      );
    }
    return listener(input);
  };

type Handlers = {
  readonly [K in keyof DesktopInvoke]: (
    input: DesktopInvoke[K]
  ) => Promise<void> | void;
};

const invokeSchemas: {
  readonly [K in keyof DesktopInvoke]: Schema.Schema<
    DesktopInvoke[K],
    (typeof DesktopInvoke)[K]["Encoded"]
  >;
} = DesktopInvoke;

const invokeListener = <K extends keyof DesktopInvoke>(
  channel: K,
  handlers: Handlers
): readonly [string, Listener] => {
  const decode = Schema.decodeUnknownSync(invokeSchemas[channel]);
  return [
    desktopChannel(channel),
    fromApp("call", async (input) => {
      await handlers[channel](decode(input));
    }),
  ];
};

export const invokeListeners = (handlers: Handlers): Listeners =>
  ownKeys(DesktopInvoke).map((channel) => invokeListener(channel, handlers));

type Reads = {
  readonly [K in keyof DesktopRead]: () => Promise<DesktopRead[K]>;
};

export const readListeners = (reads: Reads): Listeners =>
  ownKeys(DesktopRead).map((channel) => [
    desktopReadChannel(channel),
    fromApp("read", () => reads[channel]()),
  ]);

type Calls = {
  readonly [K in keyof DesktopCallInput]: (
    input: DesktopCallInput[K]
  ) => Promise<DesktopCallOutput[K]>;
};

const callSchemas: {
  readonly [K in keyof DesktopCallInput]: {
    readonly input: Schema.Schema<DesktopCallInput[K], DesktopCallRequest[K]>;
    readonly output: Schema.Schema<
      DesktopCallOutput[K],
      (typeof DesktopCall)[K]["output"]["Encoded"]
    >;
  };
} = DesktopCall;

const callListener = <K extends keyof DesktopCallInput>(
  channel: K,
  calls: Calls
): readonly [string, Listener] => {
  const { input, output } = callSchemas[channel];
  const decode = Schema.decodeUnknownSync(input);
  const encode = Schema.encodeSync(output);
  return [
    desktopCallChannel(channel),
    fromApp("call", async (raw) => encode(await calls[channel](decode(raw)))),
  ];
};

export const callListeners = (calls: Calls): Listeners =>
  ownKeys(DesktopCall).map((channel) => callListener(channel, calls));

export const handleIpc = (listeners: Listeners) => {
  for (const [channel, listener] of listeners) {
    ipcMain.handle(channel, listener);
  }
};
