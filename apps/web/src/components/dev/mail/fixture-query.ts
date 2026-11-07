import type { SettingsQuery } from "@/settings/api/settings-query";

const ignore = () => undefined;

export const fixtureQuery = <Data>(
  state: string,
  data: Data
): SettingsQuery<Data> => {
  if (state === "loading") {
    return { data: undefined, error: null, refetch: ignore };
  }
  if (state === "error") {
    return {
      data: undefined,
      error: new TypeError("Failed to fetch"),
      refetch: ignore,
    };
  }
  return { data, error: null, refetch: ignore };
};
