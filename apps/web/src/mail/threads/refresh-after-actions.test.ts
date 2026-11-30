import { expect, test } from "bun:test";
import {
  MutationObserver,
  QueryClient,
  QueryObserver,
} from "@tanstack/react-query";
import { THREAD_ACTION_KEY } from "@/mail/data/mail-queries";
import { mailRefresher } from "@/mail/threads/refresh-after-actions";

const AFTER_FETCH = Number.POSITIVE_INFINITY;

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

const harness = async () => {
  const client = new QueryClient();
  let fetches = 0;
  const observer = new QueryObserver(client, {
    queryKey: ["mail", "inbox"],
    queryFn: () => {
      fetches += 1;
      return fetches;
    },
    staleTime: Number.POSITIVE_INFINITY,
  });
  const unsubscribe = observer.subscribe(() => undefined);
  await settle();
  let finish: () => void = () => undefined;
  const action = new MutationObserver(client, {
    mutationKey: THREAD_ACTION_KEY,
    mutationFn: () =>
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
  });
  return {
    client,
    fetches: () => fetches,
    act: () => {
      action.mutate();
      return settle();
    },
    finish: async () => {
      finish();
      await settle();
      await settle();
    },
    unsubscribe,
  };
};

test("a hint with no thread action in flight refetches mail at once", async () => {
  const { client, fetches, unsubscribe } = await harness();
  mailRefresher(client).refresh(AFTER_FETCH);
  await settle();
  expect(fetches()).toBe(2);
  unsubscribe();
});

test("a hint during a thread action refetches once the action settles", async () => {
  const { client, fetches, act, finish, unsubscribe } = await harness();
  const refresher = mailRefresher(client);
  await act();
  refresher.refresh(AFTER_FETCH);
  refresher.refresh(AFTER_FETCH);
  await settle();
  expect(fetches()).toBe(1);
  await finish();
  expect(fetches()).toBe(2);
  refresher.close();
  unsubscribe();
});

test("closing drops a refresh still waiting on an action", async () => {
  const { client, fetches, act, finish, unsubscribe } = await harness();
  const refresher = mailRefresher(client);
  await act();
  refresher.refresh();
  refresher.close();
  await finish();
  expect(fetches()).toBe(1);
  unsubscribe();
});

test("a hint skips mail fetched after the cutoff it carries", async () => {
  const { client, fetches, unsubscribe } = await harness();
  mailRefresher(client).refresh(0);
  await settle();
  expect(fetches()).toBe(1);
  unsubscribe();
});

test("a hint during a thread action skips mail refreshed since it landed", async () => {
  const { client, fetches, act, finish, unsubscribe } = await harness();
  const refresher = mailRefresher(client);
  await act();
  refresher.refresh();
  await client.refetchQueries({ queryKey: ["mail"] });
  expect(fetches()).toBe(2);
  await finish();
  expect(fetches()).toBe(2);
  refresher.close();
  unsubscribe();
});
