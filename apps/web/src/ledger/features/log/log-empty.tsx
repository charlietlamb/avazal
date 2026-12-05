import { cn } from "@avazal/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  BUTTON_BASE,
  BUTTON_VARIANT,
} from "@/ledger/components/controls/button-styles";
import { useLogSearch } from "@/ledger/features/log/use-log-search";
import { sourcesOptions } from "@/ledger/queries/source-queries";

const EMPTY =
  "flex min-h-0 grow basis-0 flex-col items-center justify-center gap-3 text-ink-muted text-label/4.5";

export function LogEmpty() {
  const { data: sources } = useQuery(sourcesOptions());
  const { search } = useLogSearch();
  if (sources?.items.length !== 0) {
    const filtered =
      Boolean(search.q) ||
      Boolean(search.sources?.length) ||
      Boolean(search.people?.length);
    return (
      <div className={EMPTY}>
        {filtered ? "No events match these filters" : "No events yet"}
      </div>
    );
  }
  return (
    <div className={EMPTY}>
      No sources connected yet
      <Link
        className={cn(BUTTON_BASE, BUTTON_VARIANT.primary, "rounded-md")}
        search={{ add: true }}
        to="/sources"
      >
        Connect a source
      </Link>
    </div>
  );
}
