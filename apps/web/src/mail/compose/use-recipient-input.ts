import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { type KeyboardEvent, useState } from "react";
import {
  contactsMatching,
  needsServerMatches,
  withServerMatches,
} from "@/contacts/contact-matches";
import {
  contactSuggestionsQuery,
  contactsListQuery,
} from "@/contacts/contacts-queries";
import {
  recipientKeyAction,
  suggestionHighlight,
  suggestionMove,
  withRecipient,
} from "@/mail/compose/compose-recipients";
import { unknownRecipient } from "@/mail/compose/compose-send";
import { addressProblem } from "@/mail/compose/recipients/address-problem";
import type { Address } from "@/mail/compose/recipients/addresses";

const NONE: readonly Address[] = [];

const SEARCH_FAILED =
  "Couldn't search your contacts. Type the full email address.";

interface Picker {
  readonly closed: boolean;
  readonly index: number | null;
  readonly text: string;
}

export function useRecipientInput({
  onRecipients,
  onTyped,
  recipients,
  typed,
}: {
  readonly onRecipients: (recipients: readonly string[]) => void;
  readonly onTyped: (text: string) => void;
  readonly recipients: readonly string[];
  readonly typed: string;
}) {
  const local =
    useQuery({ ...contactsListQuery, select: contactsMatching(typed) }).data ??
    NONE;
  const search = useQuery({
    ...contactSuggestionsQuery(needsServerMatches(local) ? typed : ""),
    placeholderData: keepPreviousData,
  });
  const suggestions =
    typed.trim() === ""
      ? NONE
      : withServerMatches(local, search.data ?? NONE, typed);
  const [picker, setPicker] = useState<Picker>({
    closed: true,
    index: null,
    text: typed,
  });
  const [checked, setChecked] = useState(typed);
  const problem = checked === typed ? addressProblem(typed) : null;
  const current = picker.text === typed;
  const settled = local.length > 0 || !search.isPlaceholderData;
  const auto = settled ? suggestionHighlight(typed, suggestions) : null;
  const active =
    settled &&
    current &&
    picker.index !== null &&
    picker.index < suggestions.length
      ? picker.index
      : auto;
  const open = !(current && picker.closed) && suggestions.length > 0;

  const commit = (next: readonly string[]) => {
    onRecipients(next);
    onTyped("");
  };

  const choose = (index: number) => {
    const contact = settled ? suggestions[index] : undefined;
    if (contact) {
      commit(withRecipient(recipients, contact));
    }
  };

  const onSuggestionKey = (event: KeyboardEvent<HTMLInputElement>) => {
    const move =
      open && settled
        ? suggestionMove(event, active, suggestions.length)
        : null;
    if (move === null) {
      return false;
    }
    event.preventDefault();
    if (move.kind === "choose") {
      event.currentTarget.setCustomValidity("");
      choose(move.index);
      return true;
    }
    event.stopPropagation();
    setPicker({
      closed: move.kind === "close",
      index: move.kind === "highlight" ? move.index : active,
      text: typed,
    });
    return true;
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (onSuggestionKey(event)) {
      return;
    }
    const action = recipientKeyAction(event, typed, recipients, suggestions);
    if (action.kind === "ignore") {
      return;
    }
    event.preventDefault();
    if (action.kind !== "reject") {
      event.currentTarget.setCustomValidity("");
    }
    if (open && active !== null && event.key === "Enter") {
      choose(active);
      return;
    }
    if (action.kind === "reject") {
      if (addressProblem(typed) !== null) {
        setChecked(typed);
        return;
      }
      event.currentTarget.setCustomValidity(
        search.isError ? SEARCH_FAILED : unknownRecipient(typed)
      );
      event.currentTarget.reportValidity();
      return;
    }
    commit(action.recipients);
  };

  return {
    active,
    choose,
    onBlur: () => {
      setChecked(typed);
      setPicker({ closed: true, index: active, text: typed });
    },
    onFocus: () => setPicker({ closed: false, index: active, text: typed }),
    onKeyDown,
    open,
    problem,
    suggestions,
  };
}
