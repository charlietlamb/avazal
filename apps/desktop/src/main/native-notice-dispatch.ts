import { Data } from "effect";

class NativeNoticeFailed extends Data.TaggedError("NativeNoticeFailed")<{
  readonly message: string;
}> {}

export interface NativeNotice {
  readonly close: () => void;
  off(event: "show", listener: () => void): void;
  off(event: "failed", listener: (event: unknown, error: string) => void): void;
  once(event: "show", listener: () => void): void;
  once(
    event: "failed",
    listener: (event: unknown, error: string) => void
  ): void;
  readonly show: () => void;
}

const SIGNAL_TIMEOUT_MS = 1000;

export const dispatchNativeNotice = (notification: NativeNotice) =>
  new Promise<"shown" | "uncertain">((resolve, reject) => {
    const cleanup = () => {
      clearTimeout(timer);
      notification.off("show", shown);
      notification.off("failed", failed);
    };
    const shown = () => {
      cleanup();
      resolve("shown");
    };
    const failed = (_event: unknown, error: string) => {
      cleanup();
      reject(new NativeNoticeFailed({ message: error }));
    };
    const timer = setTimeout(() => {
      cleanup();
      resolve("uncertain");
    }, SIGNAL_TIMEOUT_MS);
    notification.once("show", shown);
    notification.once("failed", failed);
    try {
      notification.show();
    } catch (error) {
      cleanup();
      reject(error);
    }
  });
