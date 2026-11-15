import { useQuery } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { runsQuery } from "@/agents/agents-queries";
import { type RunStates, runNotices, statesOf } from "@/agents/run-notices";
import { deliverNotice } from "@/notices/deliver-notice";
import { opener } from "@/notices/use-notices";

export function useRunNotices(userId: string | null) {
  const router = useRouter();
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
    for (const notice of runNotices(before, runs, userId)) {
      deliverNotice(notice, opener(router, notice));
    }
  }, [router, runs, userId]);
}
