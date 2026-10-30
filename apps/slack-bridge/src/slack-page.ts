interface PageThread {
  readonly channel_id: string;
  readonly last_read?: string;
  readonly timestamp: string;
}

export type PageResult =
  | {
      readonly ok: true;
      readonly teamId: string;
      readonly userId: string;
      readonly threads: readonly PageThread[];
    }
  | { readonly ok: false; readonly error: string };

export const readFollowedThreads = async (
  teamId: string,
  pageSize: number,
  maxPages: number
): Promise<PageResult> => {
  const token = JSON.parse(localStorage.getItem("localConfig_v2") ?? "{}")
    .teams?.[teamId]?.token;
  if (typeof token !== "string") {
    return { ok: false, error: "signed_out" };
  }
  const call = async (method: string, params: Record<string, string>) => {
    const body = new URLSearchParams({ ...params, token });
    const response = await fetch(`/api/${method}`, {
      method: "POST",
      credentials: "include",
      redirect: "error",
      cache: "no-store",
      body,
    });
    return response.ok ? response.json() : { ok: false, error: "http" };
  };
  const auth = await call("auth.test", {});
  if (!auth.ok) {
    return { ok: false, error: auth.error ?? "auth" };
  }
  const threads: PageThread[] = [];
  let cursor = "";
  for (let page = 0; page < maxPages; page++) {
    const result = await call("subscriptions.thread.getTimestamps", {
      mode: "all_subscriptions",
      limit: String(pageSize),
      priority_mode: "all",
      fetch_threads_state: "false",
      ...(cursor ? { cursor } : {}),
    });
    if (!result.ok) {
      return { ok: false, error: result.error ?? "threads" };
    }
    for (const item of result.subscriptions ?? []) {
      threads.push({
        channel_id: item.channel_id,
        timestamp: item.timestamp,
        last_read: item.last_read,
      });
    }
    cursor = result.response_metadata?.next_cursor ?? "";
    if (!cursor) {
      return { ok: true, teamId: auth.team_id, userId: auth.user_id, threads };
    }
  }
  return { ok: false, error: "too_many_threads" };
};
