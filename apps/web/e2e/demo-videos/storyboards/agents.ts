import type { Page } from "@playwright/test";
import {
  caption,
  click,
  hold,
  press,
  type Storyboard,
  type,
  uncaption,
  waitFor,
} from "../steps";
import { rail, text } from "../targets";

const SCRIPTED_AGENT_KEY = "fake_e2e_key_1234";
const QUESTION = "Should I open a pull request?";
const RUN_TIMEOUT_MS = 30_000;

const connectScriptedAgent = async (page: Page) => {
  const status = await page.evaluate(
    async (key) =>
      (
        await fetch("/v1/agents/connections", {
          method: "POST",
          credentials: "include",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ _tag: "PasteKey", key, shared: false }),
        })
      ).status,
    SCRIPTED_AGENT_KEY
  );
  if (status !== 201) {
    throw new Error(`connecting the scripted agent failed: ${status}`);
  }
};

const prompt = (page: Page) => page.locator("#prompt");
const answer = (page: Page) => page.locator("[data-question] button").first();

export const agents: Storyboard = {
  name: "agents",
  title: "Agents",
  summary: "Hand a task to a coding agent and answer it when it needs you",
  prepare: connectScriptedAgent,
  steps: [
    click(rail("Agents"), 300),
    waitFor(prompt, 900),
    caption("Hand work to an agent", "Capy, Cursor, Devin or Claude"),
    click(prompt, 300),
    type("The invite link on the pilot dashboard 404s. Can you fix it?", 700),
    press("Enter", 300),
    caption("It works in the open", "Every step streams in as it happens"),
    waitFor(text(QUESTION), 1400, RUN_TIMEOUT_MS),
    caption("And asks when it needs you", "Answer right from the run"),
    hold(1600),
    click(answer, 2600),
    uncaption,
    hold(800),
  ],
};
