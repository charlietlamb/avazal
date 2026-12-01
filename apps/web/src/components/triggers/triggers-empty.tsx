import { DescribeBox } from "@/components/triggers/describe/describe-box";

export function TriggersEmpty({
  describe,
}: {
  readonly describe: string | undefined;
}) {
  return (
    <div
      className="no-scrollbar flex min-h-0 flex-1 justify-center overflow-y-auto px-6 pt-30 pb-12"
      data-design="triggers-empty"
    >
      <div className="flex w-full max-w-150 flex-col">
        <h2 className="font-semibold text-ink text-page">
          Put an agent on watch
        </h2>
        <p className="pt-1.5 pb-5 text-ink-body text-message leading-5.5">
          Describe when it should act and what it should do. It runs in the
          background and tells you what it did.
        </p>
        <DescribeBox linked={describe} variant="hero" />
      </div>
    </div>
  );
}
