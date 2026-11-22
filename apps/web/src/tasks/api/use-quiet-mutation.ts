import {
  MutationObserver,
  type MutationObserverOptions,
  useQueryClient,
} from "@tanstack/react-query";
import { useLayoutEffect, useState } from "react";

export function useQuietMutation<Data, Vars, Context>(
  options: MutationObserverOptions<Data, Error, Vars, Context>
) {
  const queryClient = useQueryClient();
  const [observer] = useState(
    () => new MutationObserver(queryClient, options)
  );
  useLayoutEffect(() => {
    observer.setOptions(options);
  });
  return {
    mutate: (vars: Vars) => {
      observer.mutate(vars).catch(() => undefined);
    },
    mutateAsync: (vars: Vars) => observer.mutate(vars),
  };
}
