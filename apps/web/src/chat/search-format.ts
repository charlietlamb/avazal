import type { ProviderSearchState } from "@avazal/schema/chat/api/search";

const LOCAL_FIRST = "Recent messages come from Avazal first.";

export const providerNote = (
  state: ProviderSearchState,
  provider: string | null
) => {
  const source = provider ?? "your workspace";
  switch (state) {
    case "searched":
      return `${LOCAL_FIRST} Older ones were fetched from ${source}.`;
    case "unavailable":
      return `Only messages saved in Avazal are shown. Searching ${source} isn't available.`;
    case "busy":
      return `${LOCAL_FIRST} ${provider ?? "Your workspace"} is busy, so older ones may be missing. Try again in a minute.`;
    default:
      return `${LOCAL_FIRST} Older ones are fetched from ${source} when Avazal runs out of matches.`;
  }
};
