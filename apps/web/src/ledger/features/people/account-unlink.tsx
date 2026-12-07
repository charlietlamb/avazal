import { toast } from "@avazal/ui/components/toast/show-toast";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { Account, Person } from "@/ledger/api/contract/person";
import { Button } from "@/ledger/components/controls/button";
import {
  peopleKeys,
  unlinkAccountMutation,
} from "@/ledger/queries/people-queries";

export function AccountUnlink({
  account,
  personId,
}: {
  readonly account: Account;
  readonly personId: NonNullable<Person["personId"]>;
}) {
  const queryClient = useQueryClient();
  const unlink = useMutation({
    ...unlinkAccountMutation(),
    onError: () =>
      toast.error({ id: "people-unlink", title: "Couldn’t unlink that" }),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: peopleKeys.all }),
  });
  return (
    <Button
      className="ml-auto"
      disabled={unlink.isPending}
      onClick={() => unlink.mutate({ actor: account.key, personId })}
      variant="ghost"
    >
      Unlink
    </Button>
  );
}
