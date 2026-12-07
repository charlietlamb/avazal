import { useSearchBox } from "@/ledger/components/controls/use-search-box";
import { useLogSearch } from "@/ledger/features/log/use-log-search";

export function useLogSearchBox() {
  const { search, update } = useLogSearch();
  const box = useSearchBox(search.q, (q) => update({ q }, true));

  const clearFilters = () => {
    box.clear();
    update({ q: undefined, sources: undefined, people: undefined });
  };

  return { value: box.value, onChange: box.onChange, clearFilters };
}
