import { AuthTest } from "@avazal/slack/auth-test";
import { Option, Schema } from "effect";
import { slackTokenFor } from "./local-config";
import { slackApiPost, slackRequest } from "./slack-http";
import type { SlackSession } from "./slack-session";
import type { SlackTeams, TokenWindows } from "./token-window";

const SLACK_COOKIE_DOMAIN = "slack.com";
const SESSION_COOKIE = "d";
const TOKEN_TRIES = 20;
const TOKEN_POLL_MS = 500;
const MINT_TRIES = 100;
const MINT_POLL_MS = 250;
const BOOT_TIMEOUT_MS = 5000;
const BOOT_TOKEN = /"api_token":"(xoxc-[^"]+)"/;
const MISS_TTL_MS = 15 * 60 * 1000;

const SignedInAuth = Schema.extend(
  Schema.Struct({ ok: Schema.Literal(true) }),
  AuthTest
);
const decodeSignedIn = Schema.decodeUnknownOption(SignedInAuth);
const isObject = Schema.is(Schema.Object);

const WORKSPACE_DOMAIN = /^[a-z0-9][a-z0-9-]*(\.enterprise)?$/i;

export const workspaceUrl = (domain: string | null) =>
  domain !== null && WORKSPACE_DOMAIN.test(domain)
    ? `https://${domain}.slack.com/`
    : null;

export const makeSlackTokens = (slack: SlackSession, windows: TokenWindows) => {
  const tokens = new Map<string, string>();
  const cooling = new Map<string, number>();
  const pending = new Map<string, Promise<string | null>>();
  const rejected = new Set<string>();
  let generation = 0;

  const epoch = () => {
    const started = generation;
    return () => started === generation;
  };

  const verdict = async (token: string, teamId: string) => {
    if (rejected.has(token)) {
      return false;
    }
    const response = await slackApiPost(
      slack,
      "auth.test",
      new URLSearchParams({ token })
    );
    if (!(response.ok && isObject(response.json))) {
      return null;
    }
    const valid = Option.exists(
      decodeSignedIn(response.json),
      (auth) => auth.team_id === teamId || auth.enterprise_id === teamId
    );
    if (!valid) {
      rejected.add(token);
    }
    return valid;
  };

  const usable = async (teamId: string, token: string | null) =>
    token !== null && (await verdict(token, teamId)) !== false ? token : null;

  const tokenIn = (teamId: string) => (teams: SlackTeams) =>
    usable(teamId, slackTokenFor(teams, teamId));

  const hasSession = () =>
    slack.session.cookies
      .get({ domain: SLACK_COOKIE_DOMAIN, name: SESSION_COOKIE })
      .then((cookies) => cookies.length > 0)
      .catch(() => true);

  const bootToken = async (domain: string | null) => {
    const url = workspaceUrl(domain);
    if (url === null) {
      return null;
    }
    const response = await slackRequest(slack.session, {
      method: "GET",
      url,
      headers: slack.headers,
      timeoutMs: BOOT_TIMEOUT_MS,
    });
    return response === null
      ? null
      : (BOOT_TOKEN.exec(response.body)?.[1] ?? null);
  };

  const fetchToken = (teamId: string): Promise<string | null> => {
    const existing = pending.get(teamId);
    if (existing) {
      return existing;
    }
    const current = epoch();
    const inflight = hasSession()
      .then((signedIn) =>
        signedIn
          ? windows.poll(TOKEN_TRIES, TOKEN_POLL_MS, tokenIn(teamId))
          : null
      )
      .catch(() => null)
      .then((found) => {
        if (!current()) {
          return null;
        }
        if (found === null) {
          cooling.set(teamId, Date.now() + MISS_TTL_MS);
        } else {
          tokens.set(teamId, found);
        }
        return found;
      })
      .finally(() => pending.delete(teamId));
    pending.set(teamId, inflight);
    return inflight;
  };

  const isCooling = (teamId: string) => (cooling.get(teamId) ?? 0) > Date.now();

  const token = async (teamId: string) => {
    const cached = tokens.get(teamId);
    if (cached !== undefined) {
      return cached;
    }
    return isCooling(teamId) ? null : await fetchToken(teamId);
  };

  const refresh = (teamId: string) => {
    tokens.delete(teamId);
    if (isCooling(teamId)) {
      return Promise.resolve(null);
    }
    cooling.set(teamId, Date.now() + MISS_TTL_MS);
    return fetchToken(teamId);
  };

  const mint = async (teamId: string, domain: string | null) => {
    const current = epoch();
    const found =
      (await usable(teamId, await bootToken(domain))) ??
      (await windows
        .poll(MINT_TRIES, MINT_POLL_MS, tokenIn(teamId))
        .catch(() => null));
    if (found === null || !current()) {
      return null;
    }
    tokens.set(teamId, found);
    return found;
  };

  const stored = async (teamId: string) =>
    (await hasSession())
      ? windows.stored(tokenIn(teamId)).catch(() => null)
      : null;

  return {
    epoch,
    mint,
    refresh,
    stored,
    token,
    accept: (teamId: string, found: string) => {
      tokens.set(teamId, found);
      cooling.delete(teamId);
    },
    clear: () => {
      generation += 1;
      tokens.clear();
      cooling.clear();
    },
    forget: (teamId: string) => {
      tokens.delete(teamId);
    },
    thaw: () => {
      cooling.clear();
    },
  };
};
