import type {
  DesktopCallInput,
  DesktopCallOutput,
  DesktopRead,
} from "@avazal/schema/desktop";
import { DesktopCall, DesktopInvoke } from "@avazal/schema/desktop";
import {
  desktopCallChannel,
  desktopChannel,
  desktopReadChannel,
} from "@avazal/schema/desktop-bridge";
import { Schema } from "effect";
import { ipcMain } from "electron";
import { isAppUrl } from "./security";

type Handlers = {
  readonly [K in keyof DesktopInvoke]: (
    input: DesktopInvoke[K]
  ) => Promise<void> | void;
};

const decoderFor = <K extends keyof DesktopInvoke>(channel: K) =>
  Schema.decodeUnknownSync(
    DesktopInvoke[channel] as unknown as Schema.Schema<DesktopInvoke[K]>
  );

export const handleInvokes = (handlers: Handlers) => {
  for (const channel of Object.keys(handlers) as (keyof DesktopInvoke)[]) {
    const decode = decoderFor(channel);
    const handler = handlers[channel] as (input: unknown) => unknown;
    ipcMain.handle(desktopChannel(channel), async (event, input: unknown) => {
      if (!isAppUrl(event.senderFrame?.url ?? "")) {
        throw new Error("Blocked a desktop call from outside the app");
      }
      await handler(decode(input));
    });
  }
};

type Reads = {
  readonly [K in keyof DesktopRead]: () => Promise<DesktopRead[K]>;
};

export const handleReads = (reads: Reads) => {
  for (const channel of Object.keys(reads) as (keyof DesktopRead)[]) {
    ipcMain.handle(desktopReadChannel(channel), (event) => {
      if (!isAppUrl(event.senderFrame?.url ?? "")) {
        throw new Error("Blocked a desktop read from outside the app");
      }
      return reads[channel]();
    });
  }
};

type Calls = {
  readonly [K in keyof DesktopCallInput]: (
    input: DesktopCallInput[K]
  ) => Promise<DesktopCallOutput[K]>;
};

export const handleCalls = (calls: Calls) => {
  for (const channel of Object.keys(calls) as (keyof DesktopCallInput)[]) {
    const decode = Schema.decodeUnknownSync(DesktopCall[channel].input);
    const encode = Schema.encodeSync(DesktopCall[channel].output);
    ipcMain.handle(
      desktopCallChannel(channel),
      async (event, input: unknown) => {
        if (!isAppUrl(event.senderFrame?.url ?? "")) {
          throw new Error("Blocked a desktop call from outside the app");
        }
        return encode(await calls[channel](decode(input)));
      }
    );
  }
};
