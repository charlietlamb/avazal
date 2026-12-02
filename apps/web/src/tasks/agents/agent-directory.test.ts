import { expect, test } from "bun:test";
import { QueryClient } from "@tanstack/react-query";
import { AGENT_CHOICES } from "@/components/dev/chat/backends/fixture-agents";
import { persistable } from "@/data/device-cache/persist";
import {
  agentDirectoryKey,
  agentDirectoryQuery,
} from "@/tasks/agents/agent-directory";

const counting = () => {
  let fetches = 0;
  return {
    backend: {
      fetchAgentChoices: () => {
        fetches += 1;
        return Promise.resolve(AGENT_CHOICES);
      },
    },
    fetches: () => fetches,
  };
};

test("every list reads one directory that is fetched once while fresh", async () => {
  const queryClient = new QueryClient();
  const { backend, fetches } = counting();
  await queryClient.prefetchQuery(agentDirectoryQuery(backend));
  await queryClient.ensureQueryData(agentDirectoryQuery(backend));
  await queryClient.prefetchQuery(agentDirectoryQuery(backend));
  expect(fetches()).toBe(1);
  expect(queryClient.getQueryData(agentDirectoryKey)).toEqual(AGENT_CHOICES);
});

test("the directory is kept on the device so a reload paints from it", async () => {
  const queryClient = new QueryClient();
  await queryClient.prefetchQuery(agentDirectoryQuery(counting().backend));
  expect(
    persistable(queryClient).map(({ queryKey }) => queryKey)
  ).toContainEqual([...agentDirectoryKey]);
});
