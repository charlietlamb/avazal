export const testVoice = `
ticket-desc|Problem statement: {plain}. Working title: {title}.
ticket-desc|Ops flagged it twice this month. We need to {plain}. ({title})
ticket-desc|Goal: {plain}. Filed as {title}.
pr-body|Change summary: {title}~~Resolves {key}
pr-body|Takes care of {key}. Work: {title}.
pr-body|{title}. Closes out {key}
sp-root|did we ever decide what to do about how we {verb} {obj}?
sp-root|ping on the open question, we still need to {verb} {obj}
sp-root|can we pick this back up: {verb} {obj}
sp-root|noticed we haven't touched the {verb} part of {obj}
sp-qual|the scenario that bites is {qual}
sp-qual|only really matters {qual}
sp-qual|I'm thinking of the path {qual}
sp-owner|I believe {first} has a branch for this
sp-owner|{first} said they'd handle it
sp-owner|that is on {first}'s plate
sp-end|understood, appreciate it
sp-end|alright, I'll stand by
sp-end|perfect, nothing else from me
pv-a|{plain}, is this the thing that merged?
pv-a|quick audit: {plain}. current state?
pv-a|can I get a progress read on this: {plain}
pv-a2|{first} owns it and is nearly done
pv-a2|{first} said it's in review
pv-a2|it's {first}'s, almost finished
pv-turn|different subject entirely: {plain}
pv-turn|pivoting for a sec, we should also {plain}
pv-turn|unrelated, but I keep thinking about this: {plain}
pv-b1|we noticed it {qual} on Tuesday
pv-b1|painful mostly {qual}
pv-b1|the failing case is the one {qual}
pv-b2|{first} wrote the original, tag them
pv-b2|{first} could probably help here
pv-b2|worth asking {first} about this
pv-end|makes sense to me
pv-end|fine by me, go ahead
pv-end|noted, thanks all
md-root|{key} landed in the preview build: {plain}
md-root|update for {key}: {plain}
md-root|{key} progress note, {plain}
md-reply|appreciated, I'll verify on Monday
md-reply|looks good from here
md-reply|cool, I'll give it a spin first
md-late|what happened with the item we raised last week?
md-late|bumping the earlier discussion, any word?
md-late|returning to our earlier chat, is the fix live?
md-late|any movement on that change from before?
md-late-cue|back on the {obj} change we raised, has it shipped?
md-late-cue|anything new on the {obj} fix from last week?
md-late-reply|negative so far, will update
md-late-reply|soon I think
md-late-reply|looking into it this minute
md-late-last|last nudge from me on that same change, clients are chasing
md-late-last|is that earlier fix released yet?
md-late-last|reminder about the item from before
pp-root|{plain}: who is driving this?
pp-root|we're supposed to {plain}, has anyone picked it up?
pp-root|what's the status of the effort to {plain}?
pp-reply|I'm talking about the version {qual}, specifically
pp-reply|only the flavour {qual}
pp-reply|the one {qual}, correct
rl-title|Deploy bundle {n}
rl-title|Rollout {n}
rl-root|shipping this evening: {list}
rl-root|today's rollout includes: {list}
rl-root|this deploy covers: {list}
rl-reply|will keep the error board open
rl-reply|are these three in the same rollout?
rl-reply|tell me if anything looks off afterwards
rl-pr-body|Included:~{lines}
rl-pr-body|What ships here:~{lines}
ng-chat|pizza in the kitchen at noon
ng-chat|the printer jammed again, sorry
ng-chat|calendar invite for retro going out shortly
ng-chat|congrats to the new parents on the team
ng-chat|who owns the plant by the window?
ng-chat|remember to submit expenses by month end
ng-reply|yes please
ng-reply|ha, classic
ng-reply|got it, cheers
ng-reply|I have a conflict then
ng-near|workshop on {obj} naming next Monday at 10, interested?
ng-near|could we get a slot for {obj} in the planning meeting?
ng-near|reserving the big room for the {obj} offsite session
ng-near-reply|I'm in
ng-near-reply|put me down for it
ng-near-reply|different day would suit me better
`;
