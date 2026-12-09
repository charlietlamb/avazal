import { expect, test } from "bun:test";
import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { inboxKeys } from "@/ledger/queries/inbox-queries";
import { refreshInbox } from "@/ledger/queries/live-queries";

test("a reply during Undo's refresh triggers another Inbox read when Undo settles", async () => {
  const client = new QueryClient();
  const key = inboxKeys.list("done");
  const started = Promise.withResolvers<void>();
  const snapshot = Promise.withResolvers<number>();
  const caughtUp = Promise.withResolvers<void>();
  let nextClear = 1;
  const observer = new QueryObserver(client, {
    queryKey: key,
    initialData: nextClear,
    staleTime: Number.POSITIVE_INFINITY,
    queryFn: () => {
      if (nextClear === 1) {
        started.resolve();
        return snapshot.promise;
      }
      return nextClear;
    },
  });
  const unsubscribe = observer.subscribe(({ data }) => {
    if (data === 2) {
      caughtUp.resolve();
    }
  });

  try {
    const mutation = client.getMutationCache().build(client, {
      mutationKey: [...inboxKeys.all, "mark"],
      mutationFn: () => Promise.resolve(),
      onSettled: () => client.invalidateQueries({ queryKey: inboxKeys.all }),
    });
    const undo = mutation.execute(undefined);
    await started.promise;
    nextClear = 2;
    refreshInbox(client);
    snapshot.resolve(0);
    await undo;
    await caughtUp.promise;
    expect(client.getQueryData(key)).toBe(2);
  } finally {
    unsubscribe();
    client.clear();
  }
});
