import {
  decodeEnvelope,
  type Envelope,
  isFinal,
  RUN_EVENT,
} from "@avazal/schema/agents/runs/events";
import type { AgentRunId } from "@avazal/schema/agents/runs/ids";
import { runEventsPath } from "@avazal/schema/agents/runs/runs-api";
import {
  type QueryClient,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { Option } from "effect";
import { useEffect } from "react";
import { runKeys, runQuery } from "@/agents/agents-queries";
import { type RunDetail, withEnvelope } from "@/agents/run-detail";
import { connectEventStream } from "@/lib/network/event-stream";
import { shareConnection } from "@/lib/network/shared-connection";

export const applyEnvelope = (
  queryClient: QueryClient,
  runId: AgentRunId,
  envelope: Envelope
) => {
  queryClient.setQueryData<RunDetail>(runKeys.detail(runId), (detail) =>
    withEnvelope(detail, envelope)
  );
  if (envelope.event._tag === "StateChanged") {
    queryClient
      .invalidateQueries({ queryKey: runKeys.list() })
      .catch(() => undefined);
  }
};

export function useRunTranscript(runId: AgentRunId, stream = true) {
  const queryClient = useQueryClient();
  const query = useQuery(runQuery(runId));
  const live =
    stream && query.data !== undefined && !isFinal(query.data.transcript.state);

  useEffect(() => {
    if (!live) {
      return;
    }
    const lastSeq = () =>
      queryClient.getQueryData<RunDetail>(runKeys.detail(runId))?.transcript
        .lastSeq ?? 0;
    return shareConnection(`run:${runId}`, () =>
      connectEventStream({
        clearTimer: clearTimeout,
        create: () =>
          new EventSource(`${runEventsPath(runId)}?after=${lastSeq()}`),
        listeners: {
          [RUN_EVENT]: (data) =>
            Option.map(decodeEnvelope(data), (envelope) =>
              applyEnvelope(queryClient, runId, envelope)
            ),
        },
        onMessage: () => undefined,
        onOpen: () => undefined,
        random: Math.random,
        setTimer: (run, delay) => setTimeout(run, delay),
      })
    );
  }, [live, queryClient, runId]);

  return query;
}
