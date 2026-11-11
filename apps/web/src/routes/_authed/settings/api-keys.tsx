import { createFileRoute } from "@tanstack/react-router";
import { ApiKeysSection } from "@/components/settings/api-keys/api-keys-section";

export const Route = createFileRoute("/_authed/settings/api-keys")({
  component: ApiKeysSection,
});
