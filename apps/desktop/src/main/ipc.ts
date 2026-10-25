import { DesktopInvoke } from "@avazal/schema/desktop";
import { desktopChannel } from "@avazal/schema/desktop-bridge";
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
