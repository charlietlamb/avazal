import { describe, expect, test } from "bun:test";
import type { Access } from "@avazal/schema/agents/connections/access";
import type { Connection } from "@avazal/schema/agents/connections/connection";
import {
  AgentConnectionId,
  AgentDeviceId,
} from "@avazal/schema/agents/runs/ids";
import { accessBadge } from "@/agents/agent-labels";
import { agentOptions } from "@/agents/composer/agent-choices";
import { routeNotice } from "@/agents/composer/route-notice";

const device = (online: boolean): Access => ({
  _tag: "Device",
  deviceId: AgentDeviceId.make("adev_mac"),
  deviceName: "Charlie's MacBook",
  cli: "claude",
  version: "2.1.4",
  plan: "Max",
  online,
  lastSeenAt: new Date(0),
});

const connection = (id: string, fields: Partial<Connection>): Connection => ({
  id: AgentConnectionId.make(`acred_${id}`),
  harness: "claude",
  provider: "anthropic",
  label: "Triage bugs",
  principal: "charlie@avazal.com",
  access: { _tag: "Routine", routineId: "trig_1" },
  shared: false,
  mine: true,
  status: "ok",
  targets: [],
  createdAt: new Date(0),
  ...fields,
});

const PLAN_OFFLINE = connection("plan", { access: device(false) });
const ROUTINE = connection("routine", {});

describe("accessBadge", () => {
  test("names the route and where it runs", () => {
    expect(accessBadge(connection("plan", { access: device(true) }))).toBe(
      "your plan · Charlie's MacBook"
    );
    expect(accessBadge(ROUTINE)).toBe("routine");
    expect(
      accessBadge(
        connection("key", {
          harness: "devin",
          provider: "devin",
          access: { _tag: "Key", hint: "••••7c90" },
          shared: true,
        })
      )
    ).toBe("Shared · API key ••••7c90");
  });
});

describe("routeNotice", () => {
  const options = agentOptions([PLAN_OFFLINE, ROUTINE]);

  test("an online plan or a non-device route needs no notice", () => {
    const online = agentOptions([connection("on", { access: device(true) })]);
    expect(routeNotice(online[0], online, true)).toBeNull();
    expect(routeNotice(options[1], options, false)).toBeNull();
  });

  test("an offline Mac offers the same agent's other route", () => {
    expect(routeNotice(options[0], options, true)).toMatchObject({
      _tag: "Offline",
      text: "Charlie's MacBook is offline. The run starts when it's back.",
      action: { _tag: "Use", label: "Use routine", option: options[1] },
    });
  });

  test("in the browser the plan points to the vendor's web app", () => {
    expect(routeNotice(options[0], options, false)).toMatchObject({
      _tag: "Browser",
      text: "Your Claude plan runs from the Avazal app on your Mac.",
      action: { _tag: "Open", label: "Open in Claude Code ↗" },
    });
  });
});
