import { describe, expect, test } from "bun:test";
import { makeFakeServer, makeFakeSlack } from "../slack-fake";
import {
  askBridge,
  bridgeLayer,
  runWithTestClock,
  type SlackRequestInput,
} from "./bridge-testing";

const setup = () => {
  const slack = makeFakeSlack({ channels: [] });
  const layer = bridgeLayer({
    transport: slack.transport,
    server: makeFakeServer({ channels: [] }).layer,
  });
  const run = (request: SlackRequestInput) =>
    runWithTestClock(askBridge(request), layer);
  const writes = () =>
    slack.calls
      .filter((call) => call.method === "users.prefs.set")
      .map(({ params }) => `${params.name}=${params.value}`);
  return { slack, run, writes };
};

const setZone = (timeZone: string, automatic = false): SlackRequestInput => ({
  _tag: "SetTimeZone",
  workspaceId: "chws_1",
  timeZone,
  automatic,
});

describe("SlackBridge time zone requests", () => {
  test("reads the zone and whether Slack sets it automatically", async () => {
    const { run } = setup();
    expect(await run({ _tag: "ReadTimeZone", workspaceId: "chws_1" })).toEqual({
      _tag: "Done",
      value: { automatic: true, timeZone: "Europe/London" },
    });
  });

  test("turns automatic off before setting the zone, as Slack's client does, and answers with the saved zone", async () => {
    const { slack, run, writes } = setup();
    expect(await run(setZone("America/New_York"))).toEqual({
      _tag: "Done",
      value: { automatic: false, timeZone: "America/New_York" },
    });
    expect(writes()).toEqual([
      "set_tz_automatically=false",
      "tz=America/New_York",
    ]);
    expect(slack.zone).toEqual({ tz: "America/New_York", automatic: false });
  });

  test("turns automatic back on with the detected zone", async () => {
    const { slack, run } = setup();
    await run(setZone("Asia/Tokyo"));
    expect(await run(setZone("Europe/Paris", true))).toEqual({
      _tag: "Done",
      value: { automatic: true, timeZone: "Europe/Paris" },
    });
    expect(slack.zone.automatic).toBe(true);
  });

  test("a zone Slack acknowledges but ignores is not reported as done", async () => {
    const { slack, run } = setup();
    expect(await run(setZone("Mars/Olympus_Mons"))).toEqual({
      _tag: "Unknown",
      reason: "Slack didn't confirm the change",
    });
    expect(slack.zone.tz).toBe("Europe/London");
  });
});
