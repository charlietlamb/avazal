import { useNavigate } from "@tanstack/react-router";
import { SearchBox } from "@/ledger/components/controls/search-box";
import { Panel } from "@/ledger/components/panel/panel";
import { Toolbar } from "@/ledger/components/toolbar/toolbar";

export function StaffSearchToolbar({
  q,
  placeholder,
  count,
}: {
  readonly q: string | undefined;
  readonly placeholder: string;
  readonly count: string;
}) {
  const navigate = useNavigate();
  return (
    <Toolbar>
      <SearchBox
        aria-label={placeholder}
        className="mr-1 w-65 rounded-md"
        onChange={(event) =>
          navigate({
            to: ".",
            search: { q: event.target.value || undefined },
            replace: true,
          })
        }
        placeholder={placeholder}
        value={q ?? ""}
      />
      <Panel.Count className="ml-auto">{count}</Panel.Count>
    </Toolbar>
  );
}
