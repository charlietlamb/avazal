import { CloseIcon } from "@/components/mail/nav-icons";

export function ToastDismiss({ onClick }: { readonly onClick: () => void }) {
  return (
    <button
      aria-label="Dismiss"
      className="flex size-7 shrink-0 items-center justify-center rounded-sm text-ink-faint outline-none hover:bg-alpha-4 focus-visible:ring-2 focus-visible:ring-ring/30"
      onClick={onClick}
      type="button"
    >
      <CloseIcon />
    </button>
  );
}
