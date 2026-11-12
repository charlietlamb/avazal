import { makePicture, picturePath } from "@avazal/schema/agents/identity";
import { Button } from "@avazal/ui/components/buttons/button";
import { useStore } from "@tanstack/react-form";
import { Effect } from "effect";
import { useRef } from "react";
import { IdentityAvatar } from "@/components/settings/agents/identity-avatar";
import type { IdentityForm } from "@/settings/agents/use-agent-identities";

const preload = (src: string) => {
  const image = new Image();
  image.src = src;
  return image.decode().catch(() => undefined);
};

export function IdentityPictureField({
  form,
}: {
  readonly form: IdentityForm;
}) {
  const picture = useStore(form.store, (state) => state.values.picture);
  const name = useStore(form.store, (state) => state.values.name);
  const handle = useStore(form.store, (state) => state.values.handle);
  const link = useStore(form.store, (state) => state.values.avatarUrl.trim());
  const latest = useRef(picture);
  const shuffle = () => {
    const next = Effect.runSync(makePicture);
    latest.current = next;
    preload(picturePath(next)).then(() => {
      if (latest.current === next) {
        form.setFieldValue("picture", next);
      }
    });
  };
  return (
    <div className="flex items-center gap-3">
      <IdentityAvatar
        avatarUrl={link.startsWith("https://") ? link : null}
        handle={handle}
        name={name}
        picture={picture}
        size={40}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="font-medium text-ink text-label">Picture</span>
        <span className="text-ink-muted text-xs">
          Shown next to its messages in Slack and Avazal.
        </span>
      </div>
      <Button
        disabled={link !== ""}
        onClick={shuffle}
        size="mail"
        type="button"
        variant="line"
      >
        Shuffle
      </Button>
    </div>
  );
}
