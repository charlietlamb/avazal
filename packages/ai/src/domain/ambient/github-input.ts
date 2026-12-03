import {
  ISSUE_WORDS,
  PULL_REQUEST_WORDS,
} from "@avazal/schema/ambient/triggers/event-words";
import type { GithubEvent } from "@avazal/schema/ambient/triggers/github-event";
import { truncate } from "../facts/excerpt";
import { neutralizeChat } from "../prompts/neutralize";

const TITLE_CHARS = 300;

const phraseOf = (event: GithubEvent) =>
  event.family === "pullRequests"
    ? `A pull request ${PULL_REQUEST_WORDS[event.event].phrase}`
    : `An issue ${ISSUE_WORDS[event.event].phrase}`;

export const githubFitState = (event: GithubEvent) => ({
  message: {
    text: `${phraseOf(event)} in ${event.repositoryName}: ${truncate(neutralizeChat(event.title), TITLE_CHARS)}`,
    author: event.actor.type,
    place: "github",
    shared_channel: false,
    in_thread: false,
  },
});
