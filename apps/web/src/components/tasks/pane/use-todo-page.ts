import { useSearch } from "@tanstack/react-router";
import { useViewableFramed } from "@/viewables/viewable-framed";

export const useOnTodoPage = () => {
  const framed = useViewableFramed();
  const full = useSearch({
    strict: false,
    select: (search: { readonly full?: true }) => search.full === true,
  });
  return framed || full;
};
