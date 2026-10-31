import { describe, expect, test } from "bun:test";
import { slackTeams, slackTokenFor } from "./local-config";

const config = (teams: Record<string, unknown>) => JSON.stringify({ teams });

describe("slack localConfig_v2", () => {
  test("reads a workspace token by team id", () => {
    const teams = slackTeams(config({ T1: { id: "T1", token: "xoxc-1" } }));
    expect(slackTokenFor(teams, "T1")).toBe("xoxc-1");
  });

  test("finds an Enterprise Grid session stored under the org id", () => {
    const teams = slackTeams(
      config({
        E1: {
          id: "E1",
          enterprise_id: "E1",
          token: "xoxc-org",
          team_ids: ["T1", "T2"],
        },
      })
    );
    expect({
      byOrg: slackTokenFor(teams, "E1"),
      byWorkspace: slackTokenFor(teams, "T2"),
      unknown: slackTokenFor(teams, "T9"),
    }).toEqual({ byOrg: "xoxc-org", byWorkspace: "xoxc-org", unknown: null });
  });

  test("matches an entry keyed differently from its id", () => {
    const teams = slackTeams(
      config({ E1: { id: "T3", enterprise_id: "E1", token: "xoxc-3" } })
    );
    expect(slackTokenFor(teams, "T3")).toBe("xoxc-3");
  });

  test("ignores missing, malformed and tokenless config", () => {
    expect([
      slackTeams(null).size,
      slackTeams("{nope").size,
      slackTeams(config({ T1: { id: "T1" } })).size,
    ]).toEqual([0, 0, 0]);
  });
});
