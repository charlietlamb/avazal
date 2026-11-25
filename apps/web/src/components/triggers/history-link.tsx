import { Link } from "@tanstack/react-router";

export function HistoryLink({ trigger }: { readonly trigger?: string }) {
  return (
    <Link
      className="font-medium text-ink-faint text-label leading-4.5 outline-none hover:text-ink focus-visible:text-ink"
      search={{ trigger }}
      to="/settings/triggers/history"
    >
      History
    </Link>
  );
}
