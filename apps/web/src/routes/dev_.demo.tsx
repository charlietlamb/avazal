import { paintTheme } from "@avazal/ui/lib/theme/themes";
import { createFileRoute, notFound } from "@tanstack/react-router";
import { useEffect } from "react";
import { DemoPanel } from "@/components/dev/demo/demo-panel";

export const Route = createFileRoute("/dev_/demo")({
  validateSearch: (search: {
    readonly embedded?: unknown;
  }): { readonly embedded?: true } =>
    search.embedded === undefined ? {} : { embedded: true },
  ssr: false,
  beforeLoad: () => {
    if (!import.meta.env.DEV) {
      throw notFound();
    }
  },
  component: DevDemo,
});

function DevDemo() {
  const { embedded = false } = Route.useSearch();
  useEffect(() => {
    if (embedded) {
      paintTheme("dark");
    }
  }, [embedded]);
  return (
    <main className="flex h-dvh justify-center overflow-y-auto bg-panel p-4">
      <DemoPanel autoFocus className="w-full max-w-md" heading={!embedded} />
    </main>
  );
}
