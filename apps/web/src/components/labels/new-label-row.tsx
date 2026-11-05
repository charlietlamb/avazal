import { PlusIcon } from "@phosphor-icons/react";
import { LabelMarkerSlot } from "@/components/labels/label-marker-slot";

export function NewLabelRow({ onCreate }: { readonly onCreate: () => void }) {
  return (
    <li>
      <button
        className="flex h-11 w-full items-center gap-2.5 px-4 text-left text-ink-muted text-label leading-5 outline-none transition-colors duration-150 ease-out last:rounded-b-lg hover:bg-alpha-4 hover:text-ink focus-visible:bg-alpha-4 focus-visible:text-ink"
        onClick={onCreate}
        type="button"
      >
        <LabelMarkerSlot>
          <PlusIcon className="size-3" />
        </LabelMarkerSlot>
        New label
      </button>
    </li>
  );
}
