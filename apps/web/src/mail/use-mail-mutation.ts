import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { MailClient } from "@/mail/mail-client";
import { mailClient, mailKeys } from "@/mail/mail-queries";

type MailRun<T> = (client: MailClient) => Promise<T>;

export function useMailMutation() {
  const queryClient = useQueryClient();
  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: mailKeys.all });
  const { mutate } = useMutation({
    mutationFn: (run: MailRun<unknown>) => run(mailClient),
    scope: { id: "mail" },
    onSettled: invalidate,
  });
  const runAsync = async <T>(run: MailRun<T>) => {
    const result = await run(mailClient);
    await invalidate();
    return result;
  };
  return { mutate, runAsync };
}
