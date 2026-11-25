import type {
  DesktopCallRequest,
  DesktopEvent,
  DesktopInvoke,
  DesktopRead,
} from "./desktop";

export const DESKTOP_SCHEME = "com.avazal.desktop";

export const DEV_DESKTOP_SCHEME = "com.avazal.desktop.dev";

export const DESKTOP_ORIGIN = "app://avazal";

export const DESKTOP_READ_ID = "x-avazal-read-id";

export const DESKTOP_UPLOAD_ID = "x-avazal-upload-id";

export const DESKTOP_BRIDGE = "avazalDesktop";

export const DESKTOP_SIGN_IN_PATH = "/desktop/sign-in";

export const DESKTOP_RETURN_PATH = "/desktop/return";

export const DESKTOP_CONNECT_PATH = "/desktop/connect";

export const DESKTOP_CALLBACK_PATH = "/auth/callback";

export const DESKTOP_OPEN_PATH = "/open";

export const LINK_TICKET_PATH = "/api/auth/desktop/link-ticket";

export const LINK_START_PATH = "/api/auth/desktop/link";

export const desktopOpenUrl = (path: string, scheme = DESKTOP_SCHEME) =>
  `${scheme}:/${DESKTOP_OPEN_PATH}?path=${encodeURIComponent(path)}`;

export const desktopChannel = (name: string) => `avazal:${name}`;

export const desktopReadChannel = (name: string) => `avazal:read:${name}`;

export const desktopCallChannel = (name: string) => `avazal:call:${name}`;

export interface DesktopBridge {
  readonly call?: <K extends keyof DesktopCallRequest>(
    channel: K,
    input: DesktopCallRequest[K]
  ) => Promise<unknown>;
  readonly invoke: <K extends keyof DesktopInvoke>(
    channel: K,
    input: DesktopInvoke[K]
  ) => Promise<void>;
  readonly on: <K extends keyof DesktopEvent>(
    channel: K,
    listener: (payload: DesktopEvent[K]) => void
  ) => () => void;
  readonly read: <K extends keyof DesktopRead>(
    channel: K
  ) => Promise<DesktopRead[K]>;
}
