import {
  IDENTITY_PHOTO_SIZE,
  makePicture,
  picturePath,
} from "@avazal/schema/agents/identity";
import { Button } from "@avazal/ui/components/buttons/button";
import { useStore } from "@tanstack/react-form";
import { Effect } from "effect";
import { useRef, useState } from "react";
import {
  decodePhoto,
  PHOTO_ACCEPT,
  photoFileProblem,
} from "@/components/chat/profile/photo/decode-photo";
import { drawPhoto } from "@/components/chat/profile/photo/photo-crop";
import { IdentityAvatar } from "@/components/settings/agents/identity-avatar";
import type { IdentityForm } from "@/settings/agents/use-agent-identities";

const CENTER = { x: 0.5, y: 0.5, zoom: 1 };

const preload = (src: string) => {
  const image = new Image();
  image.src = src;
  return image.decode().catch(() => undefined);
};

const squarePhoto = async (file: File) => {
  const image = await decodePhoto(file);
  if (typeof image === "string") {
    return { problem: image };
  }
  const canvas = document.createElement("canvas");
  drawPhoto(canvas, image, CENTER);
  image.close();
  return { photo: canvas.toDataURL("image/png") };
};

export function IdentityPictureField({
  form,
}: {
  readonly form: IdentityForm;
}) {
  const picture = useStore(form.store, (state) => state.values.picture);
  const photo = useStore(form.store, (state) => state.values.photo);
  const name = useStore(form.store, (state) => state.values.name);
  const handle = useStore(form.store, (state) => state.values.handle);
  const [problem, setProblem] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const attempt = useRef(0);
  const settle = (mine: number, apply: () => void) => {
    if (attempt.current === mine) {
      setProblem(null);
      apply();
    }
  };
  const shuffle = () => {
    attempt.current += 1;
    const mine = attempt.current;
    const next = Effect.runSync(makePicture);
    preload(picturePath(next)).then(() =>
      settle(mine, () => {
        form.setFieldValue("picture", next);
        form.setFieldValue("photo", undefined);
      })
    );
  };
  const upload = (file: File) => {
    attempt.current += 1;
    const mine = attempt.current;
    const invalid = photoFileProblem(file);
    if (invalid !== null) {
      setProblem(invalid);
      return;
    }
    squarePhoto(file).then((result) =>
      "photo" in result
        ? settle(mine, () => form.setFieldValue("photo", result.photo))
        : setProblem(result.problem)
    );
  };
  return (
    <div className="flex items-center gap-3">
      <IdentityAvatar
        handle={handle}
        name={name}
        picture={picture}
        size={40}
        src={photo}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="font-medium text-ink text-label">Picture</span>
        <span className="text-ink-muted text-xs">
          {problem ??
            `Upload a photo, cropped to a ${IDENTITY_PHOTO_SIZE}px square, or shuffle.`}
        </span>
      </div>
      <input
        accept={PHOTO_ACCEPT}
        aria-label="Upload picture"
        className="sr-only"
        onChange={(event) => {
          const picked = event.target.files?.[0];
          event.target.value = "";
          if (picked) {
            upload(picked);
          }
        }}
        ref={input}
        type="file"
      />
      <Button
        onClick={() => input.current?.click()}
        size="mail"
        type="button"
        variant="line"
      >
        Upload
      </Button>
      <Button onClick={shuffle} size="mail" type="button" variant="line">
        Shuffle
      </Button>
    </div>
  );
}
