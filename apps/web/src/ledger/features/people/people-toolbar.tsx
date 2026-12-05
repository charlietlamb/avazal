import { useNavigate } from "@tanstack/react-router";
import { Button } from "@/ledger/components/controls/button";
import { SearchBox } from "@/ledger/components/controls/search-box";
import { plusGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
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
      <Button className="rounded-md" variant="chip">
        Source
        <span className="font-medium text-ink">All</span>
      </Button>
      <Button className="rounded-md px-2 text-xs/4" variant="ghost">
        <Icon glyph={plusGlyph} size={12} />
        Filter
      </Button>
    </Toolbar>
  );
}
