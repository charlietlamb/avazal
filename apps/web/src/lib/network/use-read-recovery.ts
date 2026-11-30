import { useEffect, useState } from "react";
import { isReadAccessLost, readRetryDelay } from "@/lib/network/read-recovery";
import { useStableCallbacks } from "@/lib/use-stable-callbacks";

interface ReadState {
  readonly error: unknown;
  readonly errorUpdatedAt: number;
  readonly isError: boolean;
  readonly isFetching: boolean;
  readonly refetch: (options?: { cancelRefetch?: boolean }) => Promise<unknown>;
}

export function useReadRecovery(read: ReadState) {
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
  const callbacks = useStableCallbacks({
    retry: () => {
      if (read.isFetching || deadline > Date.now()) {
        return;
      }
      return read.refetch({ cancelRefetch: false });
    },
  });
  return {
    accessLost: read.isError && isReadAccessLost(read.error),
    retryDisabled: read.isFetching || remaining > 0,
    retryLabel: remaining > 0 ? `Retry in ${remaining}s` : "Retry",
    retry: callbacks.retry,
  };
}
