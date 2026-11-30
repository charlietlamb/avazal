import { type QueryKey, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { isReadAccessLost, readRetryDelay } from "@/lib/network/read-recovery";

interface ReadState {
  readonly error: unknown;
  readonly errorUpdatedAt: number;
  readonly isError: boolean;
  readonly isFetching: boolean;
}

export function useReadRecovery(read: ReadState, queryKey: QueryKey) {
  const client = useQueryClient();
  const deadline = read.isError
    ? read.errorUpdatedAt + readRetryDelay(read.error)
    : 0;
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (deadline <= Date.now()) {
      return;
    }
    const timer = setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (current >= deadline) {
        clearInterval(timer);
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [deadline]);
  const remaining = Math.max(
    0,
    Math.ceil((deadline - Math.max(now, read.errorUpdatedAt)) / 1000)
  );
  return {
    accessLost: read.isError && isReadAccessLost(read.error),
    retryDisabled: read.isFetching || remaining > 0,
    retryLabel: remaining > 0 ? `Retry in ${remaining}s` : "Retry",
    retry: () => {
      const current = client.getQueryState(queryKey);
      if (current?.fetchStatus !== "idle") {
        return;
      }
      const currentDeadline =
        current.status === "error"
          ? current.errorUpdatedAt + readRetryDelay(current.error)
          : 0;
      if (currentDeadline > Date.now()) {
        return;
      }
      return client.refetchQueries(
        { queryKey, exact: true, type: "active" },
        { cancelRefetch: false }
      );
    },
  };
}
