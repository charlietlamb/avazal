import { KbdChord } from "@avazal/ui/components/kbd";
import {
  ArrowBendDownLeftIcon,
  HashIcon,
  MagnifyingGlassIcon,
  PlusIcon,
  SquareSplitHorizontalIcon,
} from "@phosphor-icons/react";
import { motion } from "motion/react";
import { demoMotion } from "@/components/landing/demo/demo-motion";
import { COMMANDS } from "@/components/landing/workspace-demo/workspace-demo-script";

const ICONS = [HashIcon, PlusIcon, SquareSplitHorizontalIcon];

export function WorkspaceDemoCommand() {
  return (
    <motion.div
      animate={{ opacity: 1, y: 0 }}
      className="absolute inset-x-3 top-15 z-10 mx-auto max-w-96 overflow-hidden rounded-xl border border-border bg-popover shadow-lg"
      exit={{ opacity: 0, y: -4, transition: demoMotion()?.exit }}
      initial={{ opacity: 0, y: -4 }}
      transition={demoMotion()?.enter}
    >
      <div className="flex h-11 items-center gap-2.5 border-border-subtle border-b px-3.5 text-ink text-label">
        <MagnifyingGlassIcon className="size-4 text-icon" />
        <span className="flex-1">launch</span>
        <KbdChord keys="mod+k" />
      </div>
      <div className="space-y-0.5 p-1.5">
        {COMMANDS.map(({ label, keys }, index) => {
          const Icon = ICONS[index];
          return (
            <div
              className="flex h-8 items-center gap-2.5 rounded-item px-2 text-ink text-label first:bg-alpha-6"
              key={keys}
            >
              {Icon ? <Icon className="size-4 text-icon" /> : null}
              <span className="flex-1">{label}</span>
              {index === 0 ? (
                <ArrowBendDownLeftIcon className="size-3.5 text-icon" />
              ) : (
                <KbdChord keys={keys} />
              )}
            </div>
          );
        })}
      </div>
    </motion.div>
  );
}
