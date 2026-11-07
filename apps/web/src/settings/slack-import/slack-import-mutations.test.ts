import { describe, expect, test } from "bun:test";
import type { ImportSettings } from "@avazal/schema/chat/connections/import-settings";
import { ChatWorkspaceId, ConversationId } from "@avazal/schema/chat/ids";
import {
  MutationObserver,
  QueryClient,
  QueryObserver,
} from "@tanstack/react-query";
import {
  channelImportMutation,
  importModeMutation,
} from "@/settings/slack-import/slack-import-mutations";
import { importSettingsQuery } from "@/settings/slack-import/slack-import-queries";

const WORKSPACE = ChatWorkspaceId.make("chws_test");
const GENERAL = ConversationId.make("chcv_general");

const SERVER: ImportSettings = {
  mode: "selected",
  conversations: [
    {
      conversationId: GENERAL,
      enabled: false,
      joined: true,
      history: "waiting",
      messages: 0,
    },
  ],
};

const deferred = <A>() => {
  let resolve: (value: A) => void = () => undefined;
  let reject: (error: Error) => void = () => undefined;
  const promise = new Promise<A>((ok, fail) => {
    resolve = ok;
    reject = fail;
  });
  return { promise, resolve, reject };
};

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

const key = importSettingsQuery(WORKSPACE).queryKey;

const watchSettings = (client: QueryClient, fetchSettings: () => unknown) => {
  const observer = new QueryObserver(client, {
    queryKey: key,
    queryFn: fetchSettings,
    staleTime: Number.POSITIVE_INFINITY,
  });
  return observer.subscribe(() => undefined);
};

describe("slack import mutations", () => {
  test("a poll that resolves after the switch does not flip it back", async () => {
    const client = new QueryClient();
    client.setQueryData(key, SERVER);
    const poll = deferred<ImportSettings>();
    const write = deferred<undefined>();
    const unsubscribe = watchSettings(client, () => poll.promise);
    const polling = client.refetchQueries({ queryKey: key });
    const toggled = new MutationObserver(
      client,
      channelImportMutation(client, WORKSPACE, () => write.promise)
    ).mutate({ conversationId: GENERAL, enabled: true });
    await settle();
    poll.resolve(SERVER);
    await polling.catch(() => undefined);
    await settle();
    expect(
      client.getQueryData<ImportSettings>(key)?.conversations[0]?.enabled
    ).toBe(true);
    write.resolve(undefined);
    await toggled;
    unsubscribe();
  });

  test("a failed mode change restores the saved mode", async () => {
    const client = new QueryClient();
    client.setQueryData(key, SERVER);
    const unsubscribe = watchSettings(client, () => SERVER);
    const write = deferred<undefined>();
    const changed = new MutationObserver(
      client,
      importModeMutation(client, WORKSPACE, () => write.promise)
    ).mutate("all");
    await settle();
    expect(client.getQueryData<ImportSettings>(key)?.mode).toBe("all");
    write.reject(new Error("offline"));
    await changed.catch(() => undefined);
    expect(client.getQueryData<ImportSettings>(key)?.mode).toBe("selected");
    unsubscribe();
  });
});
