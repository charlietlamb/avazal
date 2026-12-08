import { createHmac, timingSafeEqual } from "node:crypto";

export const SLACK_AGENT_PREFIX = "avs_";
const LIFETIME_SECONDS = 300;
const TOKEN = /^avs_([A-Z0-9]+)\.([A-Z0-9]+)\.(\d+)\.([\w-]+)$/;

export interface SlackAsker {
  readonly teamId: string;
  readonly userId: string;
}

const signatureOf = (secret: string, claim: string) =>
  createHmac("sha256", secret).update(claim).digest("base64url");

export const signSlackAgentToken = (
  secret: string,
  { teamId, userId }: SlackAsker,
  nowMillis: number
) => {
  const expires = Math.floor(nowMillis / 1000) + LIFETIME_SECONDS;
  const claim = `${teamId}.${userId}.${expires}`;
  return `${SLACK_AGENT_PREFIX}${claim}.${signatureOf(secret, claim)}`;
};

export const readSlackAgentToken = (
  secret: string,
  token: string,
  nowMillis: number
): SlackAsker | undefined => {
  const [, teamId = "", userId = "", expires = "", given = ""] =
    TOKEN.exec(token) ?? [];
  const expected = Buffer.from(
    signatureOf(secret, `${teamId}.${userId}.${expires}`)
  );
  const actual = Buffer.from(given);
  return expected.length === actual.length &&
    timingSafeEqual(expected, actual) &&
    Number(expires) * 1000 > nowMillis
    ? { teamId, userId }
    : undefined;
};
