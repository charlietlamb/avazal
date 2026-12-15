import type { NewRun } from "@/agents/use-new-run";
import { RunImagePreview } from "@/components/agents/run-image-preview";
import { AttachmentRemove } from "@/components/chat/composer/attachments/attachment-remove";
import { MEDIA_TILE } from "@/components/chat/composer/attachments/attachment-styles";

export function NewRunImages({ form }: { readonly form: NewRun["form"] }) {
  return (
    <form.Field mode="array" name="images">
      {(field) =>
        field.state.value.length === 0 ? null : (
          <ul className="flex gap-2 px-4 pb-1" data-attachments="">
            {field.state.value.map(({ id, image }, index) => (
              <li className={MEDIA_TILE} key={id} title={image.name}>
                <RunImagePreview image={image} size={48} />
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
