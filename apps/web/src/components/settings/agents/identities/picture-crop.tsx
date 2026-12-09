import { Button } from "@avazal/ui/components/buttons/button";
import { useRef } from "react";
import {
  drawPhoto,
  type PhotoCrop,
} from "@/components/chat/profile/photo/photo-crop";
import { PhotoCropSliders } from "@/components/chat/profile/photo/photo-crop-sliders";

export function PictureCrop({
  crop,
  image,
  onApply,
  onCancel,
  onChange,
  onError,
}: {
  readonly crop: PhotoCrop;
  readonly image: ImageBitmap;
  readonly onApply: (canvas: HTMLCanvasElement) => void;
  readonly onCancel: () => void;
  readonly onChange: (key: keyof PhotoCrop, value: number) => void;
  readonly onError: (reason: string) => void;
}) {
  const canvas = useRef<HTMLCanvasElement | null>(null);
  return (
    <div className="col-span-2 flex items-center gap-4 rounded-lg border border-border-subtle p-3">
      <canvas
        aria-label="Picture crop preview"
        className="size-32 shrink-0 rounded-xl"
        ref={(node) => {
          canvas.current = node;
          if (node) {
            const error = drawPhoto(node, image, crop);
            if (error !== null) {
              canvas.current = null;
              onError(error);
            }
          }
        }}
      />
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <PhotoCropSliders crop={crop} disabled={false} onChange={onChange} />
        <div className="flex justify-end gap-2">
          <Button
            onClick={onCancel}
            size="mail-sm"
            type="button"
            variant="quiet"
          >
            Cancel
          </Button>
          <Button
            onClick={() => canvas.current && onApply(canvas.current)}
            size="mail-sm"
            type="button"
            variant="brand"
          >
            Use picture
          </Button>
        </div>
      </div>
    </div>
  );
}
