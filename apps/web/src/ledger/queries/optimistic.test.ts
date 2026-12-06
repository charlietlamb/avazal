import { expect, test } from "bun:test";
import {
  type DataTag,
  QueryClient,
  type QueryKey,
} from "@tanstack/react-query";
import { optimistic } from "@/ledger/queries/optimistic";

const queryKey = ["count"] as unknown as DataTag<QueryKey, number, Error>;

const setup = (seed?: number) => {
  const queryClient = new QueryClient();
  if (seed !== undefined) {
    queryClient.setQueryData(queryKey, seed);
  }
  const rolledBack: number[] = [];
  const mutation = optimistic<number, number>(queryClient, {
    queryKey,
    apply: (current, by) => current + by,
    onRollback: (previous) => rolledBack.push(previous),
  });
  return { queryClient, mutation, rolledBack };
};

test("applies the change and rolls back to the previous value", async () => {
  const { queryClient, mutation, rolledBack } = setup(1);
  const snapshot = await mutation.onMutate(2);
  expect(queryClient.getQueryData(queryKey)).toBe(3);
  mutation.rollback(snapshot);
  expect(queryClient.getQueryData(queryKey)).toBe(1);
  expect(rolledBack).toEqual([1]);
});

test("leaves an empty cache alone", async () => {
  const { queryClient, mutation, rolledBack } = setup();
  const snapshot = await mutation.onMutate(2);
  expect(snapshot).toEqual({ previous: undefined });
  mutation.rollback(snapshot);
  expect(queryClient.getQueryData(queryKey)).toBeUndefined();
  expect(rolledBack).toEqual([]);
});
