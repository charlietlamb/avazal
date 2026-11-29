import type { Clarify } from "@avazal/schema/ambient/triggers/describe";
import { Button } from "@avazal/ui/components/buttons/button";
import type { DescribeBox } from "@/triggers/use-describe-box";

export function DescribeClarify({
  box,
  clarify,
}: {
  readonly box: DescribeBox;
  readonly clarify: Clarify;
}) {
  return (
    <>
      <p className="font-medium text-ink text-label leading-4.5">
        {clarify.question}
      </p>
      <div className="flex items-center gap-1.5">
        <fieldset
          aria-label={clarify.question}
          className="flex flex-wrap items-center gap-1.5"
        >
          {clarify.choices.map((choice) => (
            <Button
              key={choice}
              onClick={() => box.actions.choose(choice)}
              size="mail"
              variant="line"
            >
              {choice}
            </Button>
          ))}
        </fieldset>
        <span className="flex-1" />
        <Button onClick={box.actions.cancel} size="mail" variant="quiet">
          Cancel
        </Button>
      </div>
    </>
  );
}
