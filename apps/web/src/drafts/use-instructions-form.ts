import type { AiSettings } from "@avazal/schema/mail-ai";
import { useAppForm } from "@avazal/ui/hooks/use-app-form";
import { useState } from "react";

type SaveResult =
  | { readonly status: "idle" }
  | { readonly status: "failed" }
  | { readonly status: "saved"; readonly instructions: string };

export const saveNote = (result: SaveResult, instructions: string) => {
  if (result.status === "failed") {
    return "Couldn't save. Try again.";
  }
  if (result.status === "saved" && result.instructions === instructions) {
    return "Saved";
  }
  return null;
};

export function useInstructionsForm({
  settings,
  update,
}: {
  readonly settings: AiSettings;
  readonly update: (settings: AiSettings) => Promise<AiSettings>;
}) {
  const [result, setResult] = useState<SaveResult>({ status: "idle" });
  const form = useAppForm({
    defaultValues: { instructions: settings.instructions },
    onSubmit: async ({ value }) => {
      setResult({ status: "idle" });
      try {
        const saved = await update({
          ...settings,
          instructions: value.instructions,
        });
        setResult({ status: "saved", instructions: saved.instructions });
      } catch {
        setResult({ status: "failed" });
      }
    },
  });
  return { form, result };
}
