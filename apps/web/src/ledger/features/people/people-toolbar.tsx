import { useNavigate } from "@tanstack/react-router";
import { SearchBox } from "@/ledger/components/controls/search-box";
import { Toolbar } from "@/ledger/components/toolbar/toolbar";

export function PeopleToolbar({ q }: { readonly q: string | undefined }) {
  const navigate = useNavigate({ from: "/people/" });
  return (
    <Toolbar>
      <SearchBox
        aria-label="Search people"
        className="mr-1 w-65 rounded-md"
        onChange={(event) =>
          navigate({
            search: { q: event.target.value || undefined },
            replace: true,
          })
        }
        placeholder="Search people"
        value={q ?? ""}
      />
    </Toolbar>
  );
}
