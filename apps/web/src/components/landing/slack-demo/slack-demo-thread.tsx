import {
  CheckCircleIcon,
  CheckIcon,
  CircleNotchIcon,
  XIcon,
} from "@phosphor-icons/react";
import { motion } from "motion/react";
import { demoMotion } from "@/components/landing/demo/demo-motion";
import { DemoSourceIcon } from "@/components/landing/demo/demo-source";
import { SlackDemoAsk } from "@/components/landing/slack-demo/slack-demo-ask";
import { SlackDemoMessage } from "@/components/landing/slack-demo/slack-demo-message";
import { SlackDemoReveal } from "@/components/landing/slack-demo/slack-demo-reveal";
import {
  CHECKS,
  type Scene,
} from "@/components/landing/slack-demo/slack-demo-script";

export function SlackDemoThread({
  scene,
  reduced,
}: {
  readonly scene: Scene;
  readonly reduced: boolean;
}) {
  const replied = scene !== "asked";
  const answering = replied && scene !== "checking" && scene !== "reviewing";
  const ready = scene === "ready" || scene === "triggered";
  return (
    <div className="min-w-0 md:flex-1 md:border-border md:border-l">
      <div className="flex h-11 items-center gap-2 border-border border-b px-3 sm:px-4">
        <span className="font-semibold text-ink text-label">Thread</span>
        <span className="text-ink-muted text-xs"># launch</span>
        <XIcon className="ml-auto size-4 text-icon" />
      </div>
      <div className="space-y-3 px-3 py-4 sm:px-4">
        <SlackDemoAsk />
        <div className="flex items-center gap-2 text-ink-muted text-xs">
          <span className="min-w-12">{replied ? "1 reply" : "No replies"}</span>
          <span className="h-px flex-1 bg-border-subtle" />
        </div>
        <SlackDemoReveal reduced={reduced} shown={replied}>
          <SlackDemoMessage
            avatar={<img alt="" height={32} src="/favicon.svg" width={32} />}
            label="APP"
            name="Avazal"
            time="10:42"
          >
            <div className="mb-2.5 space-y-1">
              {CHECKS.map(({ kind, name, pending, done }, index) => {
                const finished =
                  answering || (index === 0 && scene === "reviewing");
                return (
                  <SlackDemoReveal
                    className="flex items-center gap-1.5 text-ink-muted text-xs"
                    key={kind}
                    reduced={reduced}
                    shown={index === 0 || scene !== "checking"}
                  >
                    <DemoSourceIcon kind={kind} size={13} />
                    <span className="font-medium text-ink">{name}</span>
                    <span className="truncate">
                      {finished ? done : pending}
                    </span>
                    {finished ? (
                      <CheckIcon className="size-3 shrink-0" />
                    ) : (
                      <CircleNotchIcon className="size-3 shrink-0" />
                    )}
                  </SlackDemoReveal>
                );
              })}
            </div>
            <SlackDemoReveal reduced={reduced} shown={answering}>
              <p>
                Yes, you’re clear to launch.
                <motion.span
                  animate={{ opacity: Number(ready) }}
                  initial={false}
                  transition={ready ? demoMotion()?.enter : demoMotion()?.exit}
                >
                  {" "}
                  CI is green and the last Linear blocker is closed.
                </motion.span>
              </p>
            </SlackDemoReveal>
            <SlackDemoReveal
              className="mt-2.5 rounded-lg border border-border bg-alpha-2 p-2.5"
              reduced={reduced}
              shown={ready}
            >
              <div className="flex items-center gap-1.5 font-semibold text-ink text-label">
                <CheckCircleIcon className="size-4 shrink-0" />
                Launch checks passed
              </div>
              <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-ink-muted text-xs">
                <span className="flex items-center gap-1.5">
                  <DemoSourceIcon kind="github" size={12} /> deploy #184
                </span>
                <span className="flex items-center gap-1.5">
                  <DemoSourceIcon kind="linear" size={12} /> ENG-248
                </span>
              </div>
            </SlackDemoReveal>
          </SlackDemoMessage>
        </SlackDemoReveal>
      </div>
    </div>
  );
}
