import type { TargetRow } from "../store/targets-repository";

export const CHOOSE_ACTION = "choose_channels";
export const CHOOSE_CALLBACK = "choose_channels";
export const CHOOSE_BLOCK = "channels";
export const CHOOSE_ELEMENT = "selected";

const text = (value: string) => ({ type: "mrkdwn", text: value });
const plain = (value: string) => ({ type: "plain_text", text: value });

const STATUS: Record<string, string> = {
  shared: "Paused: shared channel",
  unshared: "Paused: no longer shared, an admin can resume it",
  archived: "Paused: archived",
  bot_removed: "Removed in Slack",
  access_lost: "Removed in Slack",
  shredded: "Deleted",
};

const statusOf = (row: TargetRow) =>
  row.state === "recording"
    ? "Recording"
    : (STATUS[row.pause_reason ?? ""] ?? "Paused");

export const recordedOf = (rows: readonly TargetRow[]) =>
  rows.filter((row) => row.state !== "stopped");

export const homeView = (rows: readonly TargetRow[], canChoose: boolean) => {
  const recorded = recordedOf(rows);
  return {
    type: "home",
    blocks: [
      { type: "header", text: plain("Avazal Ledger") },
      {
        type: "section",
        text: text(
          recorded.length === 0
            ? "No channels are recorded. Nothing is recorded until someone chooses a channel."
            : "These channels are recorded to your Avazal ledger:"
        ),
      },
      ...recorded.map((row) => ({
        type: "section",
        text: text(`*#${row.name ?? row.target}*  ${statusOf(row)}`),
      })),
      ...(canChoose
        ? [
            {
              type: "actions",
              elements: [
                {
                  type: "button",
                  action_id: CHOOSE_ACTION,
                  text: plain("Choose channels"),
                },
              ],
            },
          ]
        : [
            {
              type: "context",
              elements: [
                text(
                  "Channel choices can't be changed from Slack for your account. This list is read-only."
                ),
              ],
            },
          ]),
      {
        type: "context",
        elements: [
          text(
            "To stop the app seeing a channel, remove it from the channel's integrations. Inviting it records nothing."
          ),
        ],
      },
    ],
  };
};

export const chooseModal = (initial: readonly string[]) => ({
  type: "modal",
  callback_id: CHOOSE_CALLBACK,
  title: plain("Choose channels"),
  submit: plain("Save"),
  close: plain("Cancel"),
  blocks: [
    {
      type: "input",
      block_id: CHOOSE_BLOCK,
      optional: true,
      label: plain("Public channels to record"),
      element: {
        type: "multi_conversations_select",
        action_id: CHOOSE_ELEMENT,
        filter: { include: ["public"], exclude_bot_users: true },
        ...(initial.length === 0 ? {} : { initial_conversations: initial }),
      },
    },
  ],
});

export const readOnlyModal = {
  type: "modal",
  title: plain("Choose channels"),
  close: plain("Close"),
  blocks: [
    {
      type: "section",
      text: text(
        "Channel choices can't be changed from Slack for your account. Ask an Avazal admin to choose channels in the ledger."
      ),
    },
  ],
};
