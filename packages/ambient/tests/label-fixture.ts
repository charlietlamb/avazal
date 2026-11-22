import { Probability } from "@avazal/schema/ai/probability";
import type { Classification } from "@avazal/schema/ambient/classification";

type Loose = Omit<
  Partial<Classification>,
  "typeP" | "incidentP" | "asksActionP"
> & {
  readonly incidentP?: number;
  readonly asksActionP?: number;
};

export const label = ({
  incidentP,
  asksActionP,
  ...fields
}: Loose = {}): Classification => ({
  message: { source: "chat", conversationId: "chcv_a", id: "1.0" },
  type: "bug",
  typeP: Probability.make(0.9),
  source: "jev",
  policyVersion: 1,
  ...(incidentP === undefined
    ? {}
    : { incidentP: Probability.make(incidentP) }),
  ...(asksActionP === undefined
    ? {}
    : { asksActionP: Probability.make(asksActionP) }),
  ...fields,
});
