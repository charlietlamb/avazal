import { describe, expect, test } from "bun:test";
import {
  ambientDedupOf,
  type RunAssistantCall,
} from "@avazal/ambient/domain/jobs";
import { Member } from "@avazal/schema/principal";
import { Schema } from "effect";

const actor = Schema.decodeUnknownSync(Member)({
  _tag: "Member",
  userId: "user_dedup",
  organizationId: "org_dedup",
  memberId: "mem_dedup",
  role: "member",
});

const turn = (slackDm: boolean, clickId: string): RunAssistantCall => ({
  _tag: "RunAssistantCall",
  actor,
  action: {
    tool: "settings_update",
    input: { assistant: { notices: { urgent: { slackDm } } } },
  },
  clickId,
});

const idOf = (job: RunAssistantCall) => ambientDedupOf(job, 0, (key) => key).id;

describe("RunAssistantCall dedup", () => {
  test("on, off, on inside one window enqueues three distinct jobs", () => {
    const clicks = [
      turn(true, "1732845600.000100"),
      turn(false, "1732845601.000200"),
      turn(true, "1732845602.000300"),
    ];
    expect(new Set(clicks.map(idOf)).size).toBe(3);
  });

  test("a redelivered click collapses to one job", () => {
    const click = turn(true, "1732845600.000100");
    expect(idOf({ ...click })).toBe(idOf(click));
  });
});
