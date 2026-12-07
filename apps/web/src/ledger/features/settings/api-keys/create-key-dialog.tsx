import { DialogPresence } from "@avazal/ui/components/ui/dialog/dialog-presence";
import { getRouteApi } from "@tanstack/react-router";
import { CreateKeyPanel } from "@/ledger/features/settings/api-keys/create-key-panel";

const routeApi = getRouteApi("/settings/api-keys");

export function CreateKeyDialog() {
  const { create } = routeApi.useSearch();
  const navigate = routeApi.useNavigate();
  return (
    <DialogPresence value={create === true || null}>
      {() => (
        <CreateKeyPanel
          onClose={() =>
            navigate({
              search: (previous) => ({ ...previous, create: undefined }),
            })
          }
        />
      )}
    </DialogPresence>
  );
}
