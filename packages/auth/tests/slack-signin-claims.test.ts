import { describe, expect, test } from "bun:test";
import { Option } from "effect";
import { slackSigninOf } from "../src/connections/slack-signin-claims";

const segment = (value: unknown) =>
  Buffer.from(JSON.stringify(value)).toString("base64url");

const idToken = (claims: unknown) =>
  `${segment({ alg: "RS256" })}.${segment(claims)}.signature`;

const claims = {
  sub: "U0ANA",
  email: "ana@acme.test",
  email_verified: true,
  name: "Ana",
  picture: "https://avatars.test/ana.png",
  "https://slack.com/user_id": "U0ANA",
  "https://slack.com/team_id": "T0ACME",
};

describe("slackSigninOf", () => {
  test("reads the Slack user, team and profile from the id token", () => {
    expect(slackSigninOf(idToken(claims))).toEqual(
      Option.some({
        email: "ana@acme.test",
        emailVerified: true,
        image: "https://avatars.test/ana.png",
        name: "Ana",
        teamId: "T0ACME",
        userId: "U0ANA",
      })
    );
  });

  test("an email Slack didn't verify stays unverified", () => {
    const { email_verified: _, ...unverified } = claims;
    expect(
      Option.map(slackSigninOf(idToken(unverified)), (s) => s.emailVerified)
    ).toEqual(Option.some(false));
  });

  test("a token without a team, or not a token at all, reads as nothing", () => {
    const { "https://slack.com/team_id": _, ...teamless } = claims;
    expect(slackSigninOf(idToken(teamless))).toEqual(Option.none());
    expect(slackSigninOf("not-a-jwt")).toEqual(Option.none());
    expect(slackSigninOf(null)).toEqual(Option.none());
  });
});
