import { DescribeClarify } from "@/components/triggers/describe/describe-clarify";
import { DescribedRule } from "@/components/triggers/describe/described-rule";
import type { DescribeBox } from "@/triggers/use-describe-box";

const NOTE = "text-ink-muted text-label leading-5";

const contentOf = (box: DescribeBox) => {
  const { failure, pending, reply } = box.state;
  if (pending) {
    return <p className={NOTE}>Turning that into a rule…</p>;
  }
  if (failure !== null) {
    return (
      <p className={NOTE} role="alert">
        {failure}
      </p>
    );
  }
  switch (reply?._tag) {
    case "Drafted":
      return <DescribedRule box={box} draft={reply.draft} />;
    case "Clarify":
      return <DescribeClarify box={box} clarify={reply} />;
    default:
      return null;
  }
};

export function DescribeResult({ box }: { readonly box: DescribeBox }) {
  const content = contentOf(box);
  return content === null ? null : (
    <div
      className="flex flex-col gap-2.5 border-divider border-t pt-3.5 pr-3.5 pb-3 pl-9"
      data-design="describe-result"
    >
      {content}
    </div>
  );
}
