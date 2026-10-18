import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_authed/settings/")({
  component: SettingsPage,
});

function SettingsPage() {
  return (
    <section className="flex flex-col gap-3">
      <h1 className="font-light text-3xl tracking-tight">Settings</h1>
      <p className="text-muted-foreground">
        Organization settings will live here.
      </p>
    </section>
  );
}
