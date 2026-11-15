import { createFileRoute } from "@tanstack/react-router";
import { KeyboardSection } from "@/components/settings/keyboard/keyboard-section";

export const Route = createFileRoute("/dev/keyboard")({
  component: KeyboardPreview,
});

function KeyboardPreview() {
  return (
    <main className="mx-auto w-full max-w-180 p-6">
      <KeyboardSection />
    </main>
  );
}
