import { MAX_INSTRUCTIONS } from "@avazal/schema/agents/identity";
import { FieldShell } from "@avazal/ui/components/form/field-shell";
import { Textarea } from "@avazal/ui/components/inputs/textarea";
import { IdentityPictureField } from "@/components/settings/agents/identity-picture-field";
import { handleFrom } from "@/settings/agents/identity-view";
import type { IdentityForm } from "@/settings/agents/use-agent-identities";

const required =
  (message: string) =>
  ({ value }: { value: string }) =>
    value.trim() === "" ? message : undefined;

const httpsOrEmpty = ({ value }: { value: string }) =>
  value.trim() === "" || value.trim().startsWith("https://")
    ? undefined
    : "Use an https:// image link.";

export function IdentityPersonaFields({
  form,
}: {
  readonly form: IdentityForm;
}) {
  const syncHandle = (name: string) => {
    if (form.getFieldMeta("handle")?.isTouched !== true) {
      form.setFieldValue("handle", handleFrom(name));
    }
  };
  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <form.AppField
          name="name"
          validators={{ onSubmit: required("Give the identity a name.") }}
        >
          {(field) => (
            <field.TextField
              autoComplete="off"
              label="Name"
              maxLength={40}
              onValueChange={syncHandle}
              placeholder="Claude"
              size="default"
            />
          )}
        </form.AppField>
        <form.AppField
          name="handle"
          validators={{ onSubmit: required("Pick a handle.") }}
        >
          {(field) => (
            <field.TextField
              autoComplete="off"
              label="Handle"
              maxLength={24}
              placeholder="claude"
              size="default"
            />
          )}
        </form.AppField>
      </div>
      <IdentityPictureField form={form} />
      <form.AppField name="avatarUrl" validators={{ onSubmit: httpsOrEmpty }}>
        {(field) => (
          <field.TextField
            autoComplete="off"
            description="Optional. Replaces the picture."
            label="Image link"
            placeholder="https://…"
            size="default"
          />
        )}
      </form.AppField>
      <form.Field name="instructions">
        {(field) => (
          <FieldShell
            description={`How it should behave. Agents read this from me.get. ${field.state.value.length}/${MAX_INSTRUCTIONS}`}
            field={field}
            label="Instructions"
          >
            {(control) => (
              <Textarea
                {...control}
                id={field.name}
                maxLength={MAX_INSTRUCTIONS}
                onBlur={field.handleBlur}
                onChange={(event) => field.handleChange(event.target.value)}
                placeholder="You're Charlie's coding agent. Reply in threads, keep it short."
                value={field.state.value}
              />
            )}
          </FieldShell>
        )}
      </form.Field>
    </>
  );
}
