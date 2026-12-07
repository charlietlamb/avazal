import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { positionIn } from "@/ledger/components/panel/panel-position";
import { peopleOptions } from "@/ledger/queries/people-queries";

export function usePersonPosition(personId: string) {
  const people = useQueryClient().getQueryData(peopleOptions().queryKey);
  const navigate = useNavigate();
  if (people === undefined) {
    return null;
  }
  const order = [
    ...people.items.filter((person) => person.team),
    ...people.items.filter((person) => !person.team),
  ].map(({ id }) => id);
  return positionIn(order, personId, (id) =>
    navigate({ params: { personId: id }, to: "/people/$personId" })
  );
}
