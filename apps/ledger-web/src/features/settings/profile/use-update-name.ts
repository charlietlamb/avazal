import { useMutation, useQueryClient } from "@tanstack/react-query";
import { authSessionOptions, updateUserMutation } from "@/queries/auth-queries";
import { sessionOptions } from "@/queries/settings-queries";

export function useUpdateName() {
  const queryClient = useQueryClient();
  const update = useMutation({
    ...updateUserMutation(),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: authSessionOptions().queryKey,
        }),
        queryClient.invalidateQueries({ queryKey: sessionOptions().queryKey }),
      ]),
  });
  return (name: string) => update.mutateAsync({ name });
}
