import type { ElectronApplication } from "@playwright/test";

export const SLACK_DOMAIN = process.env.SLACK_TEST_DOMAIN ?? "avazal";
const BOOT_TOKEN = /"api_token":"(xoxc-[^"]+)"/;
const SLACK_HOST = /(^|\.)slack\.com$/;
const LEADING_DOT = /^\./;

export interface SlackCookie {
  readonly domain: string;
  readonly expires: number;
  readonly httpOnly: boolean;
  readonly name: string;
  readonly path: string;
  readonly sameSite: "Strict" | "Lax" | "None";
  readonly secure: boolean;
  readonly value: string;
}

export interface SlackState {
  readonly capturedAt: string;
  readonly cookies: readonly SlackCookie[];
  readonly token?: string;
  readonly userAgent: string;
}

export const slackCookies = (cookies: readonly SlackCookie[]) =>
  cookies.filter((cookie) =>
    SLACK_HOST.test(cookie.domain.replace(LEADING_DOT, ""))
  );

export const readSlackState = (name: string): SlackState => {
  const raw = process.env[name];
  if (raw === undefined || raw === "" || raw === "SET_ME") {
    throw new Error(
      `${name} is not set; capture it with bun apps/desktop/e2e/real-slack/capture.ts`
    );
  }
  return JSON.parse(raw) as SlackState;
};

export const slackCookieHeader = (state: SlackState) =>
  state.cookies.map((cookie) => `${cookie.name}=${cookie.value}`).join("; ");

const MAX_REDIRECTS = 8;

const slackPage = async (state: SlackState, url: string) => {
  let current = url;
  for (let hop = 0; hop < MAX_REDIRECTS; hop++) {
    const response = await fetch(current, {
      redirect: "manual",
      headers: {
        accept: "text/html",
        cookie: slackCookieHeader(state),
        "user-agent": state.userAgent,
      },
    });
    const location = response.headers.get("location");
    if (location === null) {
      return response.text();
    }
    current = new URL(location, current).href;
  }
  return "";
};

const bootToken = async (state: SlackState) =>
  BOOT_TOKEN.exec(
    await slackPage(state, `https://${SLACK_DOMAIN}.slack.com/`)
  )?.[1] ?? null;

export const slackToken = async (state: SlackState) =>
  state.token ?? (await bootToken(state));

export const checkSlackState = async (state: SlackState) => {
  const token = await slackToken(state);
  if (token === null) {
    return {
      ok: false as const,
      reason: "no session token on the workspace page",
    };
  }
  const response = await fetch("https://slack.com/api/auth.test", {
    method: "POST",
    headers: {
      cookie: slackCookieHeader(state),
      "user-agent": state.userAgent,
    },
    body: new URLSearchParams({ token }),
  });
  const auth = (await response.json()) as {
    ok: boolean;
    error?: string;
    user?: string;
    user_id?: string;
    team?: string;
  };
  if (!auth.ok) {
    return { ok: false as const, reason: auth.error ?? "auth.test failed" };
  }
  const profile = await fetch("https://slack.com/api/users.info", {
    method: "POST",
    headers: {
      cookie: slackCookieHeader(state),
      "user-agent": state.userAgent,
    },
    body: new URLSearchParams({ token, user: auth.user_id ?? "" }),
  }).then(
    (reply) =>
      reply.json() as Promise<{ user?: { profile?: { email?: string } } }>
  );
  return {
    ok: true as const,
    user: auth.user ?? "",
    team: auth.team ?? "",
    email: profile.user?.profile?.email ?? "",
  };
};

const SAME_SITE = {
  Strict: "strict",
  Lax: "lax",
  None: "no_restriction",
} as const;

export const loadSlackStateIntoElectron = (
  app: ElectronApplication,
  state: SlackState
) =>
  app.evaluate(
    async ({ session }, cookies) => {
      const jar = session.fromPartition("persist:slack").cookies;
      for (const cookie of cookies) {
        await jar.set({
          url: cookie.url,
          name: cookie.name,
          value: cookie.value,
          domain: cookie.domain,
          path: cookie.path,
          secure: cookie.secure,
          httpOnly: cookie.httpOnly,
          sameSite: cookie.sameSite,
          ...(cookie.expires > 0 ? { expirationDate: cookie.expires } : {}),
        });
      }
    },
    state.cookies.map((cookie) => ({
      ...cookie,
      sameSite: SAME_SITE[cookie.sameSite],
      url: `https://${cookie.domain.replace(LEADING_DOT, "")}${cookie.path}`,
    }))
  );
