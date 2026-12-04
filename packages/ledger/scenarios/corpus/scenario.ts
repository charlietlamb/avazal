import type { EventInput } from "../../src/event";

export interface Delivery {
  readonly expected: "created" | "duplicate";
  readonly id: string;
  readonly input: EventInput;
  readonly kind: "deliver";
  readonly source: "github" | "slack" | "linear" | "agent";
  readonly webhook?: {
    readonly event: string;
    readonly payload: Readonly<Record<string, unknown>>;
  };
}

interface Link {
  readonly from: string;
  readonly rel: string;
  readonly to: string;
}

type LinkCorrection = Link & {
  readonly id: string;
  readonly kind: "correct-link";
} & (
    | { readonly action: "confirm"; readonly requiresProposal?: boolean }
    | { readonly action: "retract" | "reject" }
  );

interface IdentityCorrection {
  readonly actorKey: string;
  readonly id: string;
  readonly kind: "correct-identity";
  readonly personId: string;
}

interface ExpectedLink extends Link {
  readonly tier:
    | "asserted"
    | "verified"
    | "extracted"
    | "inferred"
    | "confirmed"
    | "rejected"
    | "absent";
}

interface SubjectProbe {
  readonly excludeSubjects?: readonly string[];
  readonly subjects: readonly string[];
}

interface Checkpoint {
  readonly expect: {
    readonly workItems?: readonly (readonly string[])[];
    readonly links?: readonly ExpectedLink[];
    readonly identities?: readonly {
      readonly actorKey: string;
      readonly personId: string | null;
      readonly candidates?: readonly string[];
    }[];
    readonly fired?: readonly {
      readonly trigger: string;
      readonly delivery: string;
    }[];
    readonly closeAsks?: readonly {
      readonly workSubject: string;
      readonly delivery: string;
      readonly open: readonly string[];
    }[];
    readonly chains?: readonly (SubjectProbe & { readonly ref: string })[];
    readonly searches?: readonly (SubjectProbe & { readonly query: string })[];
    readonly people?: readonly {
      readonly query: string;
      readonly personIds: readonly string[];
    }[];
    readonly agentRuns?: readonly {
      readonly subject: string;
      readonly inputTokens: number;
      readonly outputTokens: number;
      readonly tokenCostUsd: number;
    }[];
  };
  readonly id: string;
  readonly kind: "checkpoint";
}

interface TimelinePage {
  readonly after?: string;
  readonly expect: {
    readonly subjects: readonly string[];
    readonly memberships?: readonly (readonly string[])[];
    readonly hasMore: boolean;
  };
  readonly groupBy?: "work-item";
  readonly id: string;
  readonly kind: "page";
  readonly limit: number;
  readonly personId: string;
  readonly view: "timeline";
}

export type ScenarioStep =
  | Delivery
  | LinkCorrection
  | IdentityCorrection
  | Checkpoint
  | TimelinePage;

interface ScenarioMember {
  readonly actorKeys: readonly string[];
  readonly displayName: string;
  readonly personId: string;
  readonly verifiedEmails: readonly string[];
}

interface ScenarioTrigger {
  readonly eventType: string;
  readonly id: string;
  readonly requires?: readonly Link[];
  readonly subject?: string;
}

export interface Scenario {
  readonly id: string;
  readonly members?: readonly ScenarioMember[];
  readonly steps: readonly ScenarioStep[];
  readonly title: string;
  readonly triggers?: readonly ScenarioTrigger[];
}
