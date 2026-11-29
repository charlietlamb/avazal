import { describe, expect, test } from "bun:test";
import { AgentRunId } from "../agents/runs/ids";
import { UserId } from "../principal";
import { stepKeys } from "./step-keys";
import { TriggerId } from "./triggers/trigger-id";

const run = AgentRunId.make("arun_1");
const user = UserId.make("usr_1");

describe("step keys", () => {
  test("match the SA and TV idempotency keys", () => {
    expect([
      stepKeys.runNotice(run, "asks", 7),
      stepKeys.triggerPaused(TriggerId.make("trg_1"), new Date(1000)),
      stepKeys.triggerTurnOn(TriggerId.make("trg_1"), new Date(2000)),
      stepKeys.channelDraft(run, "chcv_1"),
      stepKeys.listRow(run, "lst_1"),
      stepKeys.welcome(user),
      stepKeys.draft("chcv_1:1.0", "acme/web#12"),
      stepKeys.urgent("chcv_1", "1.0", user),
    ]).toEqual([
      "run:arun_1:asks:7",
      "trigger:trg_1:paused:1000",
      "trigger:trg_1:turn_on:2000",
      "run:arun_1:Channel:chcv_1",
      "run:arun_1:List:lst_1",
      "welcome:usr_1",
      "draft:chcv_1:1.0:acme/web#12",
      "urgent:chcv_1:1.0:usr_1",
    ]);
  });
});
