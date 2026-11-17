import type { LocalRunSettings } from "@avazal/schema/agents/local-run-access";
import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { optimisticMutation } from "@/data/mutate";
import { INLINE_ERRORS } from "@/errors/error-policy";
import {
  fetchLocalRunSettings,
  putLocalRunSettings,
} from "@/settings/api/local-run-settings-api";

const settingsQuery = () =>
  queryOptions({
    queryKey: ["local-run-settings"],
    queryFn: ({ signal }) => fetchLocalRunSettings(signal),
    meta: INLINE_ERRORS,
  });

export function useLocalRunSettings() {
  const client = useQueryClient();
  const options = settingsQuery();
  const query = useQuery(options);
  const change = useMutation({
    ...optimisticMutation<LocalRunSettings, LocalRunSettings>(client, {
      run: putLocalRunSettings,
      scope: () => [options.queryKey],
      patch: (next) => client.setQueryData(options.queryKey, next),
    }),
    meta: INLINE_ERRORS,
  });
  return { query, change };
}
