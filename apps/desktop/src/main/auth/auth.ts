import { createHash, randomBytes } from "node:crypto";
import {
  DESKTOP_CALLBACK_PATH,
  DESKTOP_OPEN_PATH,
  DESKTOP_ORIGIN,
  DESKTOP_SCHEME,
  DESKTOP_SIGN_IN_PATH,
  LINK_START_PATH,
  LINK_TICKET_PATH,
} from "@avazal/schema/desktop/bridge";
import type {
  LinkRequest,
  SignInRequest,
} from "@avazal/schema/desktop/desktop";
import {
  desktopWorkspaceHref,
  WORKSPACE_PATHS,
} from "@avazal/schema/public/workspace-path";
import { Data, Either, Option, Schema } from "effect";
import { net, shell } from "electron";
import { absorbCookies, apiHeaders } from "./api-session";
import type { CookieJar } from "./cookie-jar";

class DesktopAuthRejected extends Data.TaggedError("DesktopAuthRejected")<{
  readonly path: string;
  readonly status: number;
  readonly message: string;
}> {}

class SignInLinkExpired extends Data.TaggedError("SignInLinkExpired")<{
  readonly message: string;
}> {}

const PENDING_MS = 10 * 60 * 1000;
const TRAILING_SLASH = /\/$/;
const APP_PATH = /^\/(?![/\\])/;
const TOKEN_PATH = "/api/auth/electron/token";

const base64Url = (bytes: Buffer) => bytes.toString("base64url");

export const challengeOf = (verifier: string) =>
  base64Url(createHash("sha256").update(verifier).digest());

const HandoffCode = Schema.Struct({
  identifier: Schema.String,
  state: Schema.String,
});

const LinkTicket = Schema.Struct({ ticket: Schema.String });

const decodeHandoffJson = Schema.decodeUnknownOption(
  Schema.parseJson(HandoffCode)
);
const decodeTicket = Schema.decodeUnknownSync(LinkTicket);

export const decodeHandoff = (token: string) =>
  Either.getRight(Either.try(() => decodeURIComponent(token))).pipe(
    Option.map((text) => Buffer.from(text, "base64url").toString("utf8")),
    Option.flatMap(decodeHandoffJson),
    Option.getOrNull
  );

export type DeepLink =
  | { readonly kind: "callback"; readonly token: string }
  | { readonly kind: "open"; readonly path: string }
  | { readonly kind: "unknown" };

const UNKNOWN: DeepLink = { kind: "unknown" };

export const parseDeepLink = (
  raw: string,
  scheme: string = DESKTOP_SCHEME
): DeepLink => {
  const url = URL.canParse(raw) ? new URL(raw) : null;
  if (url?.protocol !== `${scheme}:`) {
    return UNKNOWN;
  }
  const route = `/${url.hostname}${url.pathname}`.replace(TRAILING_SLASH, "");
  if (route === DESKTOP_CALLBACK_PATH && url.hash.startsWith("#token=")) {
    return { kind: "callback", token: url.hash.slice("#token=".length) };
  }
  const path = url.searchParams.get("path");
  if (route === DESKTOP_OPEN_PATH && path !== null && APP_PATH.test(path)) {
    return { kind: "open", path: desktopWorkspaceHref(path) };
  }
  return UNKNOWN;
};

const returnPath = (path: string | undefined) => {
  if (path === undefined || !APP_PATH.test(path)) {
    return WORKSPACE_PATHS.home;
  }
  const url = new URL(desktopWorkspaceHref(path), DESKTOP_ORIGIN);
  return `${url.protocol}//${url.host}` === DESKTOP_ORIGIN &&
    APP_PATH.test(url.pathname)
    ? `${url.pathname}${url.search}${url.hash}`
    : WORKSPACE_PATHS.home;
};

export const makeDesktopAuth = ({
  apiUrl,
  webUrl,
  jar,
  openExternal = (url: string) => shell.openExternal(url, { activate: true }),
  post = (url: string, init: RequestInit) => net.fetch(url, init),
}: {
  readonly apiUrl: string;
  readonly webUrl: string;
  readonly jar: CookieJar;
  readonly openExternal?: (url: string) => Promise<void>;
  readonly post?: (url: string, init: RequestInit) => Promise<Response>;
}) => {
  const pending = new Map<
    string,
    { verifier: string; expires: number; returnTo: string }
  >();

  const call = async (path: string, body: unknown) => {
    const response = await post(new URL(path, apiUrl).href, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...apiHeaders(jar),
      },
      body: JSON.stringify(body),
    });
    absorbCookies(jar, response);
    if (!response.ok) {
      throw new DesktopAuthRejected({
        path,
        status: response.status,
        message: `${path} ${response.status}`,
      });
    }
    const json: unknown = await response.json();
    return json;
  };

  const requestSignIn = ({ flow, returnTo }: SignInRequest) => {
    const state = base64Url(randomBytes(16));
    const verifier = base64Url(randomBytes(32));
    pending.set(state, {
      verifier,
      expires: Date.now() + PENDING_MS,
      returnTo: returnPath(returnTo),
    });
    const url = new URL(DESKTOP_SIGN_IN_PATH, webUrl);
    url.searchParams.set("client_id", "electron");
    url.searchParams.set("code_challenge", challengeOf(verifier));
    url.searchParams.set("code_challenge_method", "S256");
    url.searchParams.set("state", state);
    url.searchParams.set("flow", flow);
    return openExternal(url.href);
  };

  const completeSignIn = async (token: string) => {
    const code = decodeHandoff(token);
    const entry = code ? pending.get(code.state) : undefined;
    if (!(code && entry) || entry.expires < Date.now()) {
      throw new SignInLinkExpired({
        message: "This sign-in link has expired. Try again.",
      });
    }
    pending.delete(code.state);
    await call(TOKEN_PATH, {
      token: code.identifier,
      state: code.state,
      code_verifier: entry.verifier,
    });
    return entry.returnTo;
  };

  const linkUrl = async (link: LinkRequest) => {
    const { ticket } = decodeTicket(await call(LINK_TICKET_PATH, link));
    const url = new URL(LINK_START_PATH, webUrl);
    url.searchParams.set("ticket", ticket);
    return url.href;
  };

  const requestLink = async (link: LinkRequest) => {
    await openExternal(await linkUrl(link));
  };

  return { requestSignIn, completeSignIn, requestLink };
};

export type DesktopAuth = ReturnType<typeof makeDesktopAuth>;
