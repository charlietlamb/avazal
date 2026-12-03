import { usePaneScope } from "@avazal/ui/lib/state/pane-scope";
import { useViewableFramed } from "@/viewables/viewable-framed";

export const TODO_PAGE_COLUMN = "mx-auto w-full max-w-180";

export const useTodoPage = () => {
  const framed = useViewableFramed();
  const { inPane } = usePaneScope();
  return { framed, page: framed && !inPane };
};
