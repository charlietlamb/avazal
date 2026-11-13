import type { AgentIdentity } from "@avazal/schema/agents/identity";
import { Button } from "@avazal/ui/components/buttons/button";
import { DialogFooter } from "@avazal/ui/components/dialog-frame/dialog-footer";
import { DialogFrame } from "@avazal/ui/components/dialog-frame/dialog-frame";
import { Tabs } from "@avazal/ui/components/tabs/tabs";
import { useStore } from "@tanstack/react-form";
import { useState } from "react";
import { IdentityAccessFields } from "@/components/settings/agents/identity-access-fields";
import { IdentityPersonaFields } from "@/components/settings/agents/identity-persona-fields";
import {
  type IdentityForm,
  useIdentityForm,
} from "@/settings/agents/use-agent-identities";

const SECTIONS = { persona: "Persona", access: "Access" } as const;
type Section = keyof typeof SECTIONS;

const PERSONA_FIELDS = ["name", "handle", "instructions"] as const;

const failingSection = (form: IdentityForm): Section | undefined => {
  const failing = (name: string) =>
    (form.getFieldMeta(name as "name")?.errors.length ?? 0) > 0;
  if (PERSONA_FIELDS.some(failing)) {
    return "persona";
  }
  return failing("permissions") ? "access" : undefined;
};

export function IdentityDialog({
  identity,
  onClose,
  onDelete,
  open,
}: {
  readonly identity: AgentIdentity | undefined;
  readonly onClose: () => void;
  readonly onDelete: (identity: AgentIdentity) => void;
  readonly open: boolean;
}) {
  const { failure, form } = useIdentityForm(identity, onClose);
  const submitting = useStore(form.store, (state) => state.isSubmitting);
  const [section, setSection] = useState<Section>("persona");
  const submit = () => {
    form
      .handleSubmit()
      .then(() => setSection((current) => failingSection(form) ?? current))
      .catch(() => undefined);
  };
  return (
    <DialogFrame
      initialFocus={() => document.getElementById("name")}
      onClose={onClose}
      open={open}
      width="form"
    >
      <DialogFrame.Header>
        <DialogFrame.Heading>
          <DialogFrame.Title>
            {identity === undefined ? "New identity" : `Edit ${identity.name}`}
          </DialogFrame.Title>
          <DialogFrame.Description>
            Agents with a key for this identity post as it in Slack and Avazal,
            limited to these permissions and yours.
          </DialogFrame.Description>
        </DialogFrame.Heading>
        <DialogFrame.Close disabled={submitting} />
      </DialogFrame.Header>
      <form
        className="contents"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <Tabs
          aria-label="Identity"
          className="-mt-2 border-border-subtle border-b"
          size="sm"
          variant="underline"
        >
          {(Object.keys(SECTIONS) as Section[]).map((key) => (
            <Tabs.Tab
              active={key === section}
              key={key}
              onClick={() => setSection(key)}
            >
              {SECTIONS[key]}
            </Tabs.Tab>
          ))}
        </Tabs>
        <div className="-mx-5 flex h-120 max-h-[60dvh] flex-col gap-4 overflow-y-auto px-5">
          <div className={section === "persona" ? "contents" : "hidden"}>
            <IdentityPersonaFields form={form} />
            {identity === undefined ? null : (
              <form.AppField name="enabled">
                {(field) => (
                  <field.SwitchField
                    description="Paused identities can't sign in, post or be prompted."
                    label="Active"
                  />
                )}
              </form.AppField>
            )}
          </div>
          <div className={section === "access" ? "contents" : "hidden"}>
            <IdentityAccessFields form={form} />
          </div>
        </div>
        {failure === null ? null : (
          <DialogFrame.Failure
            reason={failure}
            title="Couldn't save the identity"
          />
        )}
        <button className="hidden" type="submit" />
        <DialogFooter
          label={identity === undefined ? "Create identity" : "Save"}
          onCancel={onClose}
          onConfirm={submit}
          pending={submitting}
          pendingLabel="Saving…"
        >
          {identity === undefined ? null : (
            <Button
              className="h-7.5 px-2"
              onClick={() => onDelete(identity)}
              size="mail"
              type="button"
              variant="quiet"
            >
              Delete
            </Button>
          )}
        </DialogFooter>
      </form>
    </DialogFrame>
  );
}
