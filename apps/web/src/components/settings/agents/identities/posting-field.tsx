import { speaksAsOwner } from "@avazal/schema/agents/identity";
import { RadioGroup } from "@avazal/ui/components/inputs/radio-group";
import { useStore } from "@tanstack/react-form";
import { useState } from "react";
import { PostAsMeConfirm } from "@/components/settings/agents/identities/post-as-me-confirm";
import { PostingOption } from "@/components/settings/agents/identities/posting-option";
import {
  type PreviewPerson,
  SlackPreview,
} from "@/components/settings/agents/identities/slack-preview";
import { previewMode } from "@/settings/agents/identity-view";
import type { IdentityForm } from "@/settings/agents/use-agent-identities";
import type { useBot } from "@/settings/agents/use-bot";

export function PostingField({
  bot,
  form,
  owner,
}: {
  readonly bot: ReturnType<typeof useBot>;
  readonly form: IdentityForm;
  readonly owner: PreviewPerson;
}) {
  const values = useStore(form.store, (state) => state.values);
  const [confirming, setConfirming] = useState(false);
  const canOwner = speaksAsOwner(values);
  const preview = {
    handle: values.handle,
    installed: bot.installed,
    name: values.name,
    onInstall: bot.install,
    owner,
    photo: values.photo,
    picture: values.picture,
  };
  return (
    <div className="flex flex-col gap-2.5">
      <span className="font-medium text-ink-secondary text-xs">
        Posts in Slack as
      </span>
      <RadioGroup
        aria-label="Posts in Slack as"
        className="gap-0 divide-y divide-border-subtle overflow-hidden rounded-lg border border-border-subtle"
        onValueChange={(value) =>
          value === "AsOwner"
            ? setConfirming(true)
            : form.setFieldValue("posting", { _tag: "SharedBot" })
        }
        value={values.posting._tag}
      >
        <PostingOption
          description="Its name and picture on the Avazal app. Nothing to install."
          selected={values.posting._tag === "SharedBot"}
          title="Shared Avazal bot"
          value="SharedBot"
        />
        <PostingOption
          description={
            canOwner
              ? `Messages go out under your name, marked as sent via ${values.name.trim() || "this identity"}.`
              : "Only for personal identities. Org identities never post as a person."
          }
          disabled={!canOwner}
          selected={values.posting._tag === "AsOwner"}
          title="Post as me"
          value="AsOwner"
        />
      </RadioGroup>
      {canOwner && values.posting._tag === "SharedBot" ? (
        <form.AppField name="postAsOwnerFallback">
          {(field) => (
            <field.SwitchField
              description="If Slack won’t show its own name and picture, post under your name instead."
              label="Post as me when the bot can’t"
            />
          )}
        </form.AppField>
      ) : null}
      <SlackPreview {...preview} mode={previewMode(values.posting, bot.bot)} />
      <PostAsMeConfirm
        onClose={() => setConfirming(false)}
        onConfirm={() => form.setFieldValue("posting", { _tag: "AsOwner" })}
        open={confirming}
        preview={preview}
      />
    </div>
  );
}
