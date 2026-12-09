import { describe, expect, test } from "bun:test";
import {
  type GithubRepositoryId,
  NEW_GITHUB,
} from "@avazal/triggers/schema/github-when";
import { EMPTY_PROMPT } from "@/prompt/prompt-dom";
import { ledgerTriggers } from "@/triggers/ledger-triggers";
import { newValues } from "@/triggers/trigger-draft";
import { runEntry } from "@/triggers/trigger-runs";

const { api, draftOf, runWords } = ledgerTriggers;

const DEPLOYS = {
  _tag: "Github",
  deployments: { _tag: "Only", values: ["production"] },
  repositories: { _tag: "Any" },
  branches: { _tag: "Any" },
  chain: { linearLabels: { _tag: "Only", values: ["acme"] } },
} as const;

describe("ledger triggers backend", () => {
  test("reads triggers and runs from the Ledger API as the shared types", async () => {
    const triggers = await api.list();
    const runs = await api.runs();
    expect(triggers.length).toBeGreaterThan(0);
    expect(
      runs.every(({ triggerId }) => triggers.some(({ id }) => id === triggerId))
    ).toBe(true);
  });

  test("keeps deployments and chain labels through a save", async () => {
    const draft = draftOf({
      ...newValues("personal"),
      name: "Acme deploys",
      prompt: { ...EMPTY_PROMPT, text: "Tell me." },
      when: { sources: [DEPLOYS], fitsPrompt: false },
    });
    expect(draft).not.toBeNull();
    if (draft === null) {
      return;
    }
    const created = await api.create(draft);
    expect(created.when.sources).toEqual([DEPLOYS]);
    expect((await api.toggle(created.id, false)).enabled).toBe(false);
    await api.remove(created.id);
    expect((await api.list()).some(({ id }) => id === created.id)).toBe(false);
  });

  test("saves an organization trigger as organization-owned", async () => {
    const draft = draftOf({
      ...newValues("team"),
      name: "Acme deploys",
      prompt: { ...EMPTY_PROMPT, text: "Tell me." },
      when: { sources: [DEPLOYS], fitsPrompt: false },
    });
    expect(draft?.scope).toBe("team");
    if (draft === null) {
      return;
    }
    const created = await api.create(draft);
    expect(created.scope).toBe("team");
    await api.remove(created.id);
  });

  test("keeps a repository filter through a save", async () => {
    const shop = {
      ...NEW_GITHUB,
      repositories: { _tag: "Only", values: ["77" as GithubRepositoryId] },
    } as const;
    const draft = draftOf({
      ...newValues("personal"),
      name: "Shop merges",
      prompt: { ...EMPTY_PROMPT, text: "Tell me." },
      when: { sources: [shop], fitsPrompt: false },
    });
    expect(draft).not.toBeNull();
    if (draft === null) {
      return;
    }
    const created = await api.create(draft);
    expect(created.when.sources).toEqual([shop]);
    await api.remove(created.id);
  });

  const noteFor = (channel: string, text = `Post it in #${channel}.`) => {
    const start = text.indexOf(`#${channel}`);
    return {
      text,
      refs: [
        {
          kind: "channel" as const,
          id: `chcv_C0${channel.toUpperCase()}`,
          label: channel,
          start,
          end: start + channel.length + 1,
        },
      ],
    };
  };

  const channelDraft = (channel: string) =>
    draftOf({
      ...newValues("personal"),
      name: "Ship notes",
      prompt: noteFor(channel),
      when: { sources: [NEW_GITHUB], fitsPrompt: false },
    });

  test("keeps a #channel mention through a save, as the channel it posts to", async () => {
    const draft = channelDraft("team");
    expect(draft?.refs).toEqual(noteFor("team").refs);
    if (draft === null) {
      return;
    }
    const created = await api.create(draft);
    expect(created.refs).toEqual(noteFor("team").refs);
    expect(created.routes).toEqual([]);
    await api.remove(created.id);
  });

  test("refuses a channel the Avazal bot isn't in with one sentence", async () => {
    const draft = channelDraft("random");
    if (draft === null) {
      throw new Error("expected a draft");
    }
    await expect(api.create(draft)).rejects.toMatchObject({
      status: 422,
      body: {
        message: "The Avazal bot isn't in #random, so it can't post there.",
      },
    });
  });

  test("a channel run names its channel and reads as a post", async () => {
    const runs = await api.runs();
    const posted = runs.find(
      ({ report, title }) =>
        title.endsWith("#shipped") && report?.deliveries.length === 1
    );
    const missed = runs.find(
      ({ report, title }) =>
        title.endsWith("#shipped") && report?.failure !== null
    );
    expect(posted?.report?.deliveries[0]?.route).toBe("Channel");
    expect(missed?.report?.failure?.reason).toBe(
      "The Avazal bot can’t post in this channel"
    );
  });

  test("a Ledger trigger needs a GitHub event", () => {
    const values = { ...newValues("personal"), name: "No event" };
    expect(
      draftOf({ ...values, prompt: { ...EMPTY_PROMPT, text: "Tell me." } })
    ).toBeNull();
    expect(
      draftOf({
        ...values,
        prompt: { ...EMPTY_PROMPT, text: "Tell me." },
        when: { sources: [NEW_GITHUB], fitsPrompt: false },
      })
    ).not.toBeNull();
  });

  test("a DM Slack may have delivered reads Maybe sent and offers no Retry", async () => {
    const maybeSent = (await api.runs()).find(
      ({ report }) => report?.failure?.uncertain === true
    );
    expect(maybeSent).toBeDefined();
    if (maybeSent === undefined) {
      return;
    }
    expect(runEntry(maybeSent, runWords)).toMatchObject({
      label: "Maybe sent",
      status: "unconfirmed",
      fix: { retryable: false },
    });
    await expect(api.retry(maybeSent.id)).rejects.toMatchObject({
      status: 409,
      body: { message: expect.stringContaining("never sent again") },
    });
    expect(
      (await api.runs()).find(({ id }) => id === maybeSent.id)?.report?.failure
        ?.uncertain
    ).toBe(true);
  });

  test("a DM waiting to send reads Queued, not Running", async () => {
    const queued = (await api.runs()).find(({ state }) => state === "queued");
    expect(queued).toBeDefined();
    if (queued === undefined) {
      return;
    }
    expect(runEntry(queued, runWords)).toMatchObject({
      label: "Queued",
      result: "Sends in a moment",
    });
  });

  test("retries a run that wasn't sent", async () => {
    const failed = (await api.runs()).find(
      ({ report, state }) =>
        state === "failed" && report?.failure?.uncertain !== true
    );
    expect(failed).toBeDefined();
    if (failed === undefined) {
      return;
    }
    expect(runEntry(failed, runWords)?.fix?.retryable).toBe(true);
    const { runId } = await api.retry(failed.id);
    expect(runId).toBe(failed.id);
    expect((await api.runs()).find(({ id }) => id === runId)?.state).not.toBe(
      "failed"
    );
  });
});
