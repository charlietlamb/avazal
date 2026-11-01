import type { PageRead } from "./page-read";

export const readSlackSession = async (
  teamId: string,
  method: string,
  params: Readonly<Record<string, string>>,
  maxPages: number
): Promise<PageRead> => {
  if (location.origin !== "https://app.slack.com") {
    return { ok: false, error: "wrong_origin" };
  }
  type Entry = Readonly<Record<string, unknown>>;
  const isEntry = (value: unknown): value is Entry =>
    typeof value === "object" && value !== null && !Array.isArray(value);
  const tokenOf = (entry: Entry) =>
    typeof entry.token === "string" && entry.token !== "" ? entry.token : null;
  const mentions = (entry: Entry) =>
    Object.values(entry).some(
      (value) =>
        (Array.isArray(value) && value.includes(teamId)) ||
        (isEntry(value) && Object.hasOwn(value, teamId))
    );
  const storedTeams = (): Entry => {
    try {
      const parsed: unknown = JSON.parse(
        localStorage.getItem("localConfig_v2") ?? "{}"
      );
      return isEntry(parsed) && isEntry(parsed.teams) ? parsed.teams : {};
    } catch {
      return {};
    }
  };
  const signedIn = Object.entries(storedTeams()).flatMap(([key, entry]) =>
    isEntry(entry) && tokenOf(entry) !== null ? [{ key, entry }] : []
  );
  const match =
    signedIn.find(({ key }) => key === teamId) ??
    signedIn.find(({ entry }) => entry.id === teamId) ??
    signedIn.find(({ entry }) => entry.enterprise_id === teamId) ??
    signedIn.find(({ entry }) => mentions(entry));
  const token = match === undefined ? null : tokenOf(match.entry);
  if (token === null) {
    return { ok: false, error: "signed_out" };
  }
  const call = async (
    name: string,
    body: Readonly<Record<string, string>>
  ): Promise<Entry> => {
    const response = await fetch(`/api/${name}`, {
      method: "POST",
      credentials: "include",
      redirect: "error",
      cache: "no-store",
      body: new URLSearchParams({ ...body, token }),
    });
    if (!response.ok) {
      return { ok: false, error: `http_${response.status}` };
    }
    const json: unknown = await response.json();
    return isEntry(json) ? json : { ok: false, error: "invalid_json" };
  };
  const failure = (result: Entry, fallback: string): PageRead => ({
    ok: false,
    error: typeof result.error === "string" ? result.error : fallback,
  });
  const auth = await call("auth.test", {});
  if (auth.ok !== true) {
    return failure(auth, "auth");
  }
  const pages: Entry[] = [];
  let cursor = "";
  for (let page = 0; page < maxPages; page++) {
    const result = await call(
      method,
      cursor === "" ? params : { ...params, cursor }
    );
    if (result.ok !== true) {
      return failure(result, "threads");
    }
    pages.push(result);
    const metadata = result.response_metadata;
    cursor =
      isEntry(metadata) && typeof metadata.next_cursor === "string"
        ? metadata.next_cursor
        : "";
    if (cursor === "") {
      return { ok: true, auth, pages, complete: true };
    }
  }
  return { ok: true, auth, pages: [], complete: false };
};
