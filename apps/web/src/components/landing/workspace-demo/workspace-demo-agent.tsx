import { Kbd } from "@avazal/ui/components/kbd";
import {
  ArrowUpIcon,
  CheckIcon,
  CircleNotchIcon,
  PaperclipIcon,
} from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import { AgentMark } from "@/components/agents/agent-mark";
import { demoMotion } from "@/components/landing/demo/demo-motion";
import { DemoSourceIcon } from "@/components/landing/demo/demo-source";
import {
  PROMPT,
  REPLY,
  type Scene,
  STEPS,
} from "@/components/landing/workspace-demo/workspace-demo-script";

const shownSteps = (scene: Scene) => {
  if (scene === "sent") {
    return 0;
  }
  return scene === "checking" ? 1 : STEPS.length;
};

export function WorkspaceDemoAgent({ scene }: { readonly scene: Scene }) {
  const steps = shownSteps(scene);
  const replying =
    scene !== "sent" && scene !== "checking" && scene !== "reviewing";
  const finished = replying && scene !== "reply";
  const enter = demoMotion()?.enter;
  return (
    <div className="mx-auto flex size-full min-h-0 max-w-145 flex-col px-3.5 pt-4 pb-12 sm:px-6 sm:pt-7">
      <div className="flex justify-end">
        <p className="max-w-85 rounded-lg bg-chip px-3.5 py-2.5 text-ink-body text-message leading-5">
          {PROMPT}
        </p>
      </div>
      <div className="mt-5 flex items-center gap-2">
        <AgentMark harness="codex" size={20} />
        <span className="font-semibold text-ink text-label">Codex</span>
        <span className="text-ink-muted text-xs">
          {finished ? "Draft ready" : "Working"}
        </span>
      </div>
      <div className="mt-2 flex flex-col gap-1.5">
        <AnimatePresence initial={false}>
          {STEPS.slice(0, steps).map(({ kind, label }, index) => {
            const done = replying || index < steps - 1;
            return (
              <motion.div
                animate={{ opacity: 1, y: 0 }}
                className="flex items-center gap-2 text-ink-muted text-xs"
                exit={{ opacity: 0 }}
                initial={{ opacity: 0, y: 4 }}
                key={kind}
                transition={enter}
              >
                <DemoSourceIcon kind={kind} size={13} />
                <span>{label}</span>
                {done ? (
                  <CheckIcon className="size-3" />
                ) : (
                  <CircleNotchIcon className="size-3" />
                )}
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
      <div className="mt-3 min-h-24 space-y-1.5 text-ink-body text-message leading-5">
        <AnimatePresence initial={false}>
          {replying ? (
            <motion.p
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              initial={{ opacity: 0 }}
              key="reply"
              transition={enter}
            >
              {REPLY[0]}
            </motion.p>
          ) : null}
          {finished ? (
            <motion.p
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              initial={{ opacity: 0 }}
              key="draft"
              transition={enter}
            >
              {REPLY[1]}
            </motion.p>
          ) : null}
        </AnimatePresence>
      </div>
      <div className="mt-auto rounded-lg border border-border bg-popover px-3 py-2.5 text-ink-muted text-label shadow-composer">
        <p className="mb-2">Message Codex…</p>
        <div className="flex items-center gap-2">
          <PaperclipIcon className="size-4" />
          <span className="mr-auto text-xs">Codex</span>
          <Kbd>↵</Kbd>
          <span className="flex size-6 items-center justify-center rounded-control bg-alpha-4">
            <ArrowUpIcon className="size-3.5" />
          </span>
        </div>
      </div>
    </div>
  );
}
