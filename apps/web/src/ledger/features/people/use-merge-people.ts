import { toast } from "@avazal/ui/components/toast/show-toast";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import type { Person } from "@/ledger/api/contract/person";
import {
  mergeInDirectory,
  renameInDirectory,
} from "@/ledger/queries/merge-people";
import {
  mergePeopleMutation,
  peopleKeys,
  peopleOptions,
} from "@/ledger/queries/people-queries";

export function useMergePeople(person: Person) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const directory = peopleOptions();
  return useMutation({
    ...mergePeopleMutation(),
    onMutate: async ({ from, into }) => {
      await queryClient.cancelQueries({ queryKey: peopleKeys.all });
      const previous = queryClient.getQueryData(directory.queryKey);
      queryClient.setQueryData(
        directory.queryKey,
        (current) => current && mergeInDirectory(current, from, into, person.id)
      );
      return { previous };
    },
    onError: (_error, _input, context) => {
      queryClient.setQueryData(directory.queryKey, context?.previous);
      toast.error({ id: "people-merge", title: "Couldn’t link those people" });
    },
    onSuccess: ({ into }) => {
      queryClient.setQueryData(
        directory.queryKey,
        (current) => current && renameInDirectory(current, person.id, into)
      );
      if (into !== person.id) {
        navigate({
          to: "/people/$personId",
          params: { personId: into },
          replace: true,
        });
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["ledger"] });
    },
  });
}
