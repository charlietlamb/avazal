import { createFileRoute, redirect } from "@tanstack/react-router";
import { DEFAULT_SETTINGS_PATH } from "@/settings/settings-sections";

export const Route = createFileRoute("/w/settings/")({
  beforeLoad: ({ location }) => {
    throw redirect({
      to: DEFAULT_SETTINGS_PATH,
      search: location.search,
      hash: location.hash,
      replace: true,
    });
  },
});
