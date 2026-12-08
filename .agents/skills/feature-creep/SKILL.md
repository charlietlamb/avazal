---
name: feature-creep
description: Build exactly the feature the user asked for and nothing else. No new UI, states, settings, copy, refactors or "while I'm here" changes unless the user named them or they appear in the design. Use for /feature-creep, on every feature or UI task, and before reporting any change as done.
---

# Feature creep

The user asks for one thing. Build that one thing. Every extra element, state, setting, line of copy or refactor is a change they didn't ask for, have to review, and usually have to ask you to remove. Unrequested work is not a bonus. It is a defect.

## The scope

The scope is exactly two sources, and nothing else:

1. **What the user wrote** in this conversation.
2. **What the design shows**: the Paper board or mockup the user named or linked for this feature. Read values from it with `get_jsx` / `get_computed_styles`, never from memory or screenshots.

If an item is in neither, it is out of scope. Your judgment that it would be nice, expected, best practice, more complete or more polished does not put it in scope.

## Hard rules

1. **No new UI that wasn't asked for or designed.** No extra buttons, icons, menus, tooltips, badges, pills, chips, counts, dividers, headers, empty states, loading states, error states, toasts, dialogs, confirmation steps, banners, hint text, helper text, placeholder copy, keyboard shortcuts, animations or transitions. If the design doesn't draw it and the user didn't say it, it doesn't ship.
2. **No new settings, toggles, flags or options.** Build the behaviour the user described, with no switch to turn it off and no variant to choose between.
3. **No changes outside the feature.** Don't restyle, rename, reorder, refactor, "clean up", migrate or fix neighbouring code. Don't touch files the feature doesn't need.
4. **No extra backend.** No new endpoints, fields, columns, tables, events, jobs or config beyond what the feature needs to work.
5. **No speculative generality.** No props, parameters, abstractions or extension points for cases nobody asked for. Build the one case requested.
6. **Copy is verbatim.** Use the exact words from the user or the design. Don't add, reword or "improve" labels, titles or descriptions.
7. **When in doubt, leave it out.** If you can't point to the user's words or the design for an item, don't build it. Note it for the user instead.

## The only exception

You may change something outside the scope **only when the requested feature cannot work without it**. For example: a type the new field needs, a route the new screen is mounted on, an import. Keep it to the minimum that makes the feature work, and list each one in your reply with the reason.

"It would look broken without it" isn't an exception. Neither is "the design implies it" or "users would expect it". Note it for the user and let them decide.

## Workflow

### 1. Write the scope list before touching code

List every item you will build, each with its source: the user's words, quoted, or the design board and the element on it. Anything you can't source this way isn't on the list.

### 2. Build only the list

While building, if you notice something you want to add, fix or improve, don't do it. Add it to a **Not done** note and carry on.

### 3. Audit the diff

Before reporting, read the full diff (`git diff`) line by line. For every added or changed line, answer: which scope item or required dependency is this for? If there's no answer, revert that line. Check especially for:

- New components, elements or classes not in the design
- New strings that aren't the user's or the design's words
- Changes to files that aren't part of the feature
- Formatting, renaming or reordering in untouched code
- New props, options, flags or settings

### 4. Report

End with these, kept short:

- **Built:** the scope list, item by item.
- **Required changes outside the feature:** each one, with why the feature can't work without it. Omit if none.
- **Not done:** anything you noticed and didn't build or fix, one line each. The user decides. Omit if none.

## Self-check

Before you finish, ask: if the user compared the result against their message and the design side by side, would they find anything they didn't ask for? If yes, remove it.
