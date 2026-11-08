import { describe, expect, test } from "bun:test";
import type { QueryKey } from "@tanstack/react-query";
import type { AppErrorTag } from "@/errors/app-error";
import type { ErrorToast } from "@/errors/error-copy";
import { ApiError } from "@/lib/network/api";
import {
  makeQueryClient,
  type QueryErrorRule,
} from "@/lib/network/make-query-client";

const clientWith = (rules: readonly QueryErrorRule[]) => {
  const toasts: AppErrorTag[] = [];
  const presented: ErrorToast[] = [];
  const client = makeQueryClient({
    rules,
    toasts: {
      appError: (error) => toasts.push(error._tag),
      present: (toast) => presented.push(toast),
    },
  });
  return { client, presented, toasts };
};

const failQuery = (
  client: ReturnType<typeof clientWith>["client"],
  queryKey: QueryKey,
  status: number,
  meta?: { readonly inlineErrors: true }
) =>
  client
    .fetchQuery({
      queryKey,
      queryFn: () => Promise.reject(new ApiError("/v1/test", status)),
      ...(meta ? { meta } : {}),
    })
    .catch(() => undefined);

const failMutation = (
  client: ReturnType<typeof clientWith>["client"],
  error: unknown
) =>
  client
    .getMutationCache()
    .build(client, { mutationFn: () => Promise.reject(error) })
    .execute(undefined)
    .catch(() => undefined);

describe("makeQueryClient", () => {
  test("a NotFound a rule claims shows no toast", async () => {
    const claimed: QueryKey[] = [];
    const { client, toasts } = clientWith([
      {
        notFound: (queryKey) => {
          claimed.push(queryKey);
          return true;
        },
      },
    ]);
    await failQuery(client, ["chat", "ws", "messages"], 404);
    expect(claimed).toEqual([["chat", "ws", "messages"]]);
    expect(toasts).toEqual([]);
  });

  test("a NotFound no rule claims toasts once per query", async () => {
    const { client, toasts } = clientWith([{ notFound: () => false }]);
    await failQuery(client, ["mail", "thread"], 404);
    await failQuery(client, ["mail", "thread"], 404);
    expect(toasts).toEqual(["NotFound"]);
  });

  test("other failures never reach the NotFound rules", async () => {
    const claimed: QueryKey[] = [];
    const { client, toasts } = clientWith([
      {
        notFound: (queryKey) => {
          claimed.push(queryKey);
          return true;
        },
      },
    ]);
    await failQuery(client, ["chat", "ws", "messages"], 403);
    expect(claimed).toEqual([]);
    expect(toasts).toEqual(["Forbidden"]);
  });

  test("an inline query failure shows nothing", async () => {
    const { client, toasts } = clientWith([]);
    await failQuery(client, ["mail", "thread"], 403, { inlineErrors: true });
    expect(toasts).toEqual([]);
  });

  test("an unconfirmed write shows the rule's reason instead of an error toast", async () => {
    const { client, presented, toasts } = clientWith([
      { unconfirmed: () => null },
      { unconfirmed: () => "Slack may have posted it" },
    ]);
    await failMutation(client, new Error("rejected"));
    expect(toasts).toEqual([]);
    expect(presented).toEqual([
      {
        action: null,
        description: null,
        details: null,
        id: "unconfirmed:Slack may have posted it",
        title: "Slack may have posted it",
      },
    ]);
  });

  test("a failed write with no unconfirmed reason shows the error toast", async () => {
    const { client, presented, toasts } = clientWith([
      { unconfirmed: () => null },
    ]);
    await failMutation(client, new ApiError("/v1/test", 409));
    expect(presented).toEqual([]);
    expect(toasts).toEqual(["Conflict"]);
  });
});
