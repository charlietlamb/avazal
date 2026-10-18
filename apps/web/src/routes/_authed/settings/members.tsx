import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_authed/settings/members")({
  component: MembersPage,
});

function MembersPage() {
  return (
    <section className="flex flex-col gap-3">
      <h1 className="font-light text-3xl tracking-tight">Members</h1>
      <p className="text-muted-foreground">
        Organization membership will live here.
      </p>
    </section>
  );
}
