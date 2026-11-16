import { cn } from "@avazal/ui/lib/utils";
import { imageSrc } from "@/agents/run-image";
import type { NewRun } from "@/agents/use-new-run";
import { AttachmentRemove } from "@/components/chat/composer/attachments/attachment-remove";
import {
  MEDIA_TILE,
  TILE_COVER,
  TILE_RING,
} from "@/components/chat/composer/attachments/attachment-styles";

export function NewRunImages({ form }: { readonly form: NewRun["form"] }) {
  return (
    <form.Field mode="array" name="images">
      {(field) =>
        field.state.value.length === 0 ? null : (
          <ul className="flex gap-2 px-4 pb-1" data-attachments="">
            {field.state.value.map((image, index) => (
              <li
                className={MEDIA_TILE}
                key={`${index}-${image.name}`}
                title={image.name}
              >
                <img
                  alt=""
                  className="size-full object-cover"
                  draggable={false}
                  height={48}
                  src={imageSrc(image)}
                  width={48}
                />
                <span aria-hidden className={cn(TILE_COVER, TILE_RING.ready)} />
                <AttachmentRemove
                  name={image.name}
                  onRemove={() => field.removeValue(index)}
                />
              </li>
            ))}
          </ul>
        )
      }
    </form.Field>
  );
}
