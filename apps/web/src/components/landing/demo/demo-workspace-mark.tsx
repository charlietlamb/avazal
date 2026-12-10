import { LeafIcon } from "@phosphor-icons/react";

export function DemoWorkspaceMark() {
  return (
    <span className="flex size-5 shrink-0 items-center justify-center rounded-[5px] bg-linear-to-b from-emerald-400 to-emerald-600 text-white shadow-[inset_0_1px_0_rgb(255_255_255/35%),inset_0_0_0_1px_rgb(0_0_0/8%),0_1px_2px_rgb(5_150_105/30%)]">
      <LeafIcon className="size-3" weight="fill" />
    </span>
  );
}
