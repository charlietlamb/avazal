import { expect, test } from "bun:test";
import { AgentDeviceId } from "@avazal/schema/agents/device-id";
import type { Captain } from "@avazal/schema/agents/runs/harness";
import { AgentConnectionId } from "@avazal/schema/agents/runs/ids";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { captainsQuery } from "./agents-queries";
import { type AgentChoice, choiceOf } from "./composer/agent-choices";
import { type RunCaptains, useRunCaptains } from "./use-run-captains";

const connectionId = AgentConnectionId.make("acred_captains");
const scope = { connectionId, targetId: "project" };
const cloud = choiceOf(
  {
    id: connectionId,
    harness: "capy",
    name: "Capy",
    targets: [{ id: scope.targetId, label: "Project" }],
  },
  scope.targetId
);
const captain: Captain = {
  id: "captain",
  name: "Reviewer",
  avatar: { background: null, emoji: null, picture: null },
  crew: 1,
  status: "idle",
};

const captainsWith = (
  selected: AgentChoice | undefined,
  client = new QueryClient()
) => {
  let result: RunCaptains | undefined;
  function Probe() {
    result = useRunCaptains(selected);
    return null;
  }
  renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <Probe />
    </QueryClientProvider>
  );
  if (result === undefined) {
    throw new Error("Missing captain selection");
  }
  return result;
};

test("cloud choices keep captain discovery scoped to their credential and target", () => {
  const client = new QueryClient();
  client.setQueryData(captainsQuery(scope).queryKey, [captain]);
  expect(captainsWith(cloud, client)).toEqual({
    available: true,
    list: [captain],
    place: "Project",
  });
});

test("devices and missing cloud selections do not offer captains", () => {
  for (const harness of ["claude", "codex"] as const) {
    const device = choiceOf(
      {
        kind: "device",
        id: `adev_computer:${harness}`,
        deviceId: AgentDeviceId.make("adev_computer"),
        harness,
        name: "This computer",
        online: true,
        targets: [{ id: "folder", label: "Folder" }],
      },
      "folder"
    );
    expect(captainsWith(device)).toEqual({
      available: false,
      list: [],
      place: "Folder",
    });
  }
  expect(captainsWith(undefined).available).toBe(false);
  expect(captainsWith({ ...cloud, target: null }).available).toBe(false);
});

test("a failed cloud captain lookup leaves the choice available with no captains", async () => {
  const client = new QueryClient();
  await client.prefetchQuery({
    queryKey: captainsQuery(scope).queryKey,
    queryFn: () => Promise.reject(new Error("Captain lookup failed")),
    retry: false,
  });
  expect(captainsWith(cloud, client)).toEqual({
    available: true,
    list: [],
    place: "Project",
  });
});
