import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import type { StatusTone } from "@avazal/ui/lib/styles/buttons/badge-styles";
import type { Chart } from "./slack/slack-chart";

export type ButtonTone = "primary" | "danger" | "default";

export interface AppAction {
  readonly actionId: string;
  readonly blockId: string | null;
  readonly value: string | null;
}

export interface AppConfirm {
  readonly confirm: string;
  readonly danger: boolean;
  readonly deny: string;
  readonly text: string;
  readonly title: string;
}

export interface AppButton {
  readonly action: AppAction | null;
  readonly confirm: AppConfirm | null;
  readonly icon?: string;
  readonly label: string;
  readonly tone: ButtonTone;
  readonly url: string | null;
}

export interface AppOption {
  readonly description: string | null;
  readonly label: string;
  readonly url: string | null;
  readonly value: string;
}

export type SelectSource =
  | "static"
  | "users"
  | "conversations"
  | "channels"
  | "external";

export interface AppSelect {
  readonly action: AppAction | null;
  readonly confirm: AppConfirm | null;
  readonly initial: readonly string[];
  readonly multi: boolean;
  readonly options: readonly AppOption[];
  readonly placeholder: string | null;
  readonly source: SelectSource;
}

export type PickerKind = "date" | "time" | "datetime";

export type InputKind = "text" | "number" | "email" | "url";

export type AppControl =
  | { readonly kind: "button"; readonly button: AppButton }
  | {
      readonly kind: "overflow";
      readonly action: AppAction | null;
      readonly confirm: AppConfirm | null;
      readonly options: readonly AppOption[];
    }
  | { readonly kind: "select"; readonly select: AppSelect }
  | {
      readonly kind: "picker";
      readonly action: AppAction | null;
      readonly initial: string | null;
      readonly picker: PickerKind;
      readonly placeholder: string | null;
    }
  | {
      readonly kind: "choices";
      readonly action: AppAction | null;
      readonly options: readonly AppOption[];
      readonly selected: readonly string[];
      readonly style: "checkboxes" | "radios";
    }
  | {
      readonly kind: "input";
      readonly action: AppAction | null;
      readonly initial: string | null;
      readonly input: InputKind;
      readonly multiline: boolean;
      readonly placeholder: string | null;
    }
  | { readonly kind: "image"; readonly alt: string; readonly url: string }
  | { readonly kind: "unknown"; readonly label: string };

export interface AppField {
  readonly label: string | null;
  readonly value: RichText;
}

export type ContextElement =
  | { readonly kind: "text"; readonly text: RichText }
  | { readonly kind: "image"; readonly alt: string; readonly url: string };

export type TableAlign = "left" | "center" | "right";

interface AppVideo {
  readonly alt: string;
  readonly caption: string | null;
  readonly provider: string | null;
  readonly providerIconUrl: string | null;
  readonly thumbnailUrl: string;
  readonly title: string;
  readonly url: string;
}

export interface AppCall {
  readonly endedAt: Date | null;
  readonly joinUrl: string | null;
  readonly memberIds: readonly string[];
  readonly participants: number;
  readonly startedAt: Date | null;
  readonly title: string;
}

export interface AppFile {
  readonly detail: string | null;
  readonly fileType: string | null;
  readonly id: string;
  readonly name: string;
  readonly url: string | null;
}

export type AppImageSource =
  | { readonly kind: "url"; readonly url: string }
  | { readonly kind: "file"; readonly fileId: string };

export interface AppTask {
  readonly details: RichText | null;
  readonly hideTitle?: boolean;
  readonly id: string;
  readonly output: RichText | null;
  readonly sources: RichText;
  readonly status: "pending" | "in_progress" | "complete" | "error";
  readonly title: string;
}

export interface AppCard {
  readonly body: RichText;
  readonly controls: readonly AppControl[];
  readonly icon: { readonly url: string; readonly alt: string } | null;
  readonly image: { readonly url: string; readonly alt: string } | null;
  readonly kind: "card";
  readonly subtext: RichText;
  readonly subtitle: RichText;
  readonly title: RichText;
}
export interface AppIssue {
  readonly alert: string | null;
  readonly controls: readonly AppControl[];
  readonly culprit: string | null;
  readonly fields: readonly AppField[];
  readonly kind: "issue";
  readonly message: RichText | null;
  readonly note: {
    readonly label: string;
    readonly detail: string | null;
  } | null;
  readonly project: {
    readonly name: string;
    readonly url: string | null;
  } | null;
  readonly shortId: string | null;
  readonly title: string;
  readonly tone: StatusTone;
  readonly url: string | null;
}
export interface DataCell {
  readonly control: AppControl | null;
  readonly sort: string | number;
  readonly text: RichText;
}
export interface AppDataTable {
  readonly align: readonly TableAlign[];
  readonly caption: string | null;
  readonly pageSize: number;
  readonly rowHeader: number | null;
  readonly rows: readonly (readonly DataCell[])[];
}
export type AppChart = Chart;

export type AppBlock = AppBlockContent & { readonly sourceId?: string };

type AppBlockContent =
  | AppCard
  | AppIssue
  | { readonly kind: "carousel"; readonly cards: readonly AppCard[] }
  | { readonly kind: "chart"; readonly title: string; readonly chart: AppChart }
  | { readonly kind: "data_table"; readonly table: AppDataTable }
  | {
      readonly kind: "container";
      readonly title: RichText;
      readonly subtitle: RichText;
      readonly icon: AppCard["icon"];
      readonly blocks: readonly AppBlock[];
      readonly collapsible: boolean;
      readonly collapsed: boolean;
      readonly divider: boolean;
      readonly width: "narrow" | "standard" | "wide" | "full";
    }
  | {
      readonly kind: "plan";
      readonly title: string;
      readonly tasks: readonly AppTask[];
    }
  | { readonly kind: "task"; readonly task: AppTask }
  | { readonly kind: "heading"; readonly text: string }
  | {
      readonly kind: "text";
      readonly accessory: AppControl | null;
      readonly text: RichText;
    }
  | { readonly kind: "rich"; readonly text: RichText }
  | { readonly kind: "fields"; readonly fields: readonly AppField[] }
  | { readonly kind: "context"; readonly elements: readonly ContextElement[] }
  | { readonly kind: "actions"; readonly controls: readonly AppControl[] }
  | { readonly kind: "divider" }
  | {
      readonly kind: "image";
      readonly alt: string;
      readonly source: AppImageSource;
      readonly title: string | null;
    }
  | { readonly kind: "video"; readonly video: AppVideo }
  | { readonly kind: "file"; readonly file: AppFile }
  | { readonly kind: "call"; readonly call: AppCall }
  | {
      readonly kind: "input";
      readonly control: AppControl;
      readonly hint: string | null;
      readonly label: string;
      readonly optional: boolean;
    }
  | { readonly kind: "unknown"; readonly label: string };

const isButton = (
  control: AppControl
): control is Extract<AppControl, { kind: "button" }> =>
  control.kind === "button";

export const firstButtons = (
  blocks: readonly AppBlock[]
): readonly AppButton[] | null => {
  const actions = blocks.find(
    (block): block is Extract<AppBlock, { kind: "actions" }> =>
      block.kind === "actions"
  );
  return actions === undefined
    ? null
    : actions.controls.filter(isButton).map((control) => control.button);
};

export const coversText = (blocks: readonly AppBlock[]) =>
  blocks.some((block) => block.kind !== "unknown");
