import { defaultParseSearch } from "@tanstack/react-router";

export const parseChatSearch = (search: string) => {
  const parsed: Record<string, unknown> = defaultParseSearch(search);
  const params = new URLSearchParams(search);
  for (const key of ["message", "thread"]) {
    const raw = params.get(key);
    if (raw !== null && typeof parsed[key] !== "string") {
      parsed[key] = raw;
    }
  }
  return parsed;
};
