import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { runQuery, runsQuery } from "@/agents/agents-queries";
import {
  type RunStates,
  runChanges,
  runNotice,
  statesOf,
} from "@/agents/run-notices";
import { deliverNotice } from "@/notices/deliver-notice";
import { opener } from "@/notices/use-notices";

export function useRunNotices(userId: string | null) {
  const router = useRouter();
  const client = useQueryClient();
  const runs = useQuery({ ...runsQuery(), enabled: userId !== null }).data;
  const seen = useRef<RunStates | null>(null);
  useEffect(() => {
    if (runs === undefined || userId === null) {
      return;
    }
    const before = seen.current;
    seen.current = statesOf(runs);
    if (before === null) {
      return;
    }
    for (const change of runChanges(before, runs, userId)) {
      client
        .fetchQuery({ ...runQuery(change.run.id), staleTime: 0 })
        .then(
          (detail) => detail.transcript,
          () => null
        )
        .then((transcript) => {
          const notice = runNotice(change, transcript);
          deliverNotice(notice, opener(router, notice));
        });
    }
  }, [client, router, runs, userId]);
}
