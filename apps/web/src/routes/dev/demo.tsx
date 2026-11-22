import { createFileRoute } from "@tanstack/react-router";
import { DemoPanel } from "@/components/dev/demo/demo-panel";

export const Route = createFileRoute("/dev/demo")({
  component: DevDemo,
  ssr: false,
});

function DevDemo() {
  return (
    <main className="flex h-dvh justify-center overflow-y-auto bg-panel p-4">
      <DemoPanel autoFocus className="w-full max-w-md" />
    </main>
  );
}
