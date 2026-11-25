import { KEY_HARNESS_NAMES } from "@avazal/schema/agents/runs/catalog";
import { Button } from "@avazal/ui/components/buttons/button";
import { useNavigate } from "@tanstack/react-router";

export function NewRunConnect({ onClose }: { readonly onClose: () => void }) {
  const navigate = useNavigate();
  return (
    <div className="flex items-center gap-3 py-2.5 pr-2.5 pl-4">
      <p className="min-w-0 flex-1 text-ink-muted text-label">
        Connect {KEY_HARNESS_NAMES} to start a run.
      </p>
      <Button
        className="h-7.5 px-3"
        onClick={() => {
          onClose();
          navigate({ to: "/settings/coding-agents" }).catch(() => undefined);
        }}
        size="mail"
        type="button"
        variant="brand"
      >
        Connect an agent
      </Button>
    </div>
  );
}
