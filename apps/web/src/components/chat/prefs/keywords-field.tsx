import { Input } from "@avazal/ui/components/input";
import { useForm } from "@tanstack/react-form";
import { parseKeywords } from "@/chat/notify-rules";

export function KeywordsField({
  keywords,
  onSave,
}: {
  readonly keywords: readonly string[];
  readonly onSave: (keywords: readonly string[]) => void;
}) {
  const form = useForm({
    defaultValues: { keywords: keywords.join(", ") },
    onSubmit: ({ value }) => {
      const next = parseKeywords(value.keywords);
      if (next.join(",") !== keywords.join(",")) {
        onSave(next);
      }
    },
  });
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        form.handleSubmit();
      }}
    >
      <form.Field name="keywords">
        {(field) => (
          <Input
            aria-label="Keywords"
            className="h-8 text-label"
            onBlur={() => form.handleSubmit()}
            onChange={(event) => field.handleChange(event.target.value)}
            placeholder="northwind, refund, outage"
            value={field.state.value}
          />
        )}
      </form.Field>
    </form>
  );
}
