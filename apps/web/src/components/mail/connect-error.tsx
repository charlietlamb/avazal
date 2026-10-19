import { cn } from "@avazal/ui/lib/utils";
import { useMailActions } from "@/mail/mail-actions";

export function ConnectError({ className }: { readonly className?: string }) {
  const { connectError } = useMailActions();
  if (!connectError) {
    return null;
  }
  return (
    <p
      className={cn("text-destructive text-xs leading-4", className)}
      role="alert"
    >
      {connectError}
    </p>
  );
}
