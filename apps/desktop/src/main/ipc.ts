import {
  desktopCallChannel,
  desktopChannel,
  desktopReadChannel,
} from "@avazal/schema/desktop/bridge";
import type {
  DesktopCallInput,
  DesktopCallOutput,
  DesktopRead,
} from "@avazal/schema/desktop/desktop";
import { DesktopCall, DesktopInvoke } from "@avazal/schema/desktop/desktop";
import { Schema } from "effect";
import { ipcMain } from "electron";
import { isAppUrl } from "./security";

interface Sender {
  readonly senderFrame: { readonly url: string } | null;
}
type Listener = (event: Sender, input?: unknown) => Promise<unknown>;
type Listeners = readonly (readonly [string, Listener])[];

const fromApp =
  (kind: string, listener: (input: unknown) => Promise<unknown>): Listener =>
  (event, input) => {
    if (!isAppUrl(event.senderFrame?.url ?? "")) {
      return Promise.reject(
        new Error(`Blocked a desktop ${kind} from outside the app`)
      );
    }
    return listener(input);
  };

type Handlers = {
  readonly [K in keyof DesktopInvoke]: (
    input: DesktopInvoke[K]
  ) => Promise<void> | void;
};

export const invokeListeners = (handlers: Handlers): Listeners =>
  (Object.keys(handlers) as (keyof DesktopInvoke)[]).map((channel) => {
    const decode = Schema.decodeUnknownSync(
      DesktopInvoke[channel] as unknown as Schema.Schema<unknown>
    );
    const handler = handlers[channel] as (input: unknown) => unknown;
    return [
      desktopChannel(channel),
      fromApp("call", async (input) => {
        await handler(decode(input));
      }),
    ];
  });

type Reads = {
  readonly [K in keyof DesktopRead]: () => Promise<DesktopRead[K]>;
};

export const readListeners = (reads: Reads): Listeners =>
  (Object.keys(reads) as (keyof DesktopRead)[]).map((channel) => [
    desktopReadChannel(channel),
    fromApp("read", () => reads[channel]()),
  ]);

type Calls = {
  readonly [K in keyof DesktopCallInput]: (
    input: DesktopCallInput[K]
  ) => Promise<DesktopCallOutput[K]>;
};

export const callListeners = (calls: Calls): Listeners =>
  (Object.keys(calls) as (keyof DesktopCallInput)[]).map((channel) => {
    const { input, output } = DesktopCall[channel] as unknown as {
      readonly input: Schema.Schema<unknown>;
      readonly output: Schema.Schema<unknown>;
    };
    const decode = Schema.decodeUnknownSync(input);
    const encode = Schema.encodeSync(output);
    const call = calls[channel] as (input: unknown) => Promise<unknown>;
    return [
      desktopCallChannel(channel),
      fromApp("call", async (raw) => encode(await call(decode(raw)))),
    ];
  });

export const handleIpc = (listeners: Listeners) => {
  for (const [channel, listener] of listeners) {
    ipcMain.handle(channel, listener);
  }
};
