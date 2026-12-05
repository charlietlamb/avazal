export const devVoice = `
ticket-desc|{title}. In plain terms: {plain}.
ticket-desc|Customers keep hitting this one. {plain}. Scope: {title}.
ticket-desc|Tracking work to {plain}. Short name: {title}.
pr-body|{title}~~Closes {key}
pr-body|Implements the change described in {key}. {title}.
pr-body|{title}. Fixes {key}
sp-root|has anyone looked at how we {verb} {obj} lately? something feels off
sp-root|random thought, we really should {verb} {obj}
sp-root|reminder that we still need to {verb} {obj}, who has it
sp-root|bringing up {obj} again, the {verb} part specifically
sp-qual|specifically the case {qual}, that's where it hurts
sp-qual|mostly {qual}, the rest is fine
sp-qual|the bit I care about is the one {qual}
sp-owner|isn't {first} already on that one?
sp-owner|{first} picked that up last week I think
sp-owner|ask {first}, it's their change
sp-end|ok cool, thanks
sp-end|good to know, will wait for it
sp-end|great, ping me when it lands
pv-a|{plain}. can someone confirm that is what we shipped?
pv-a|status check: {plain}. where are we?
pv-a|need an update on this: {plain}
pv-a2|{first} has it, should be close
pv-a2|it's with {first} right now
pv-a2|{first} is wrapping that up
pv-turn|totally separate thing while you're all here: {plain}
pv-turn|switching topics, we also need to {plain}
pv-turn|sorry to hijack, but what about this: {plain}
pv-b1|it only matters {qual} so low priority-ish
pv-b1|the annoying case is the one {qual}
pv-b1|we saw it {qual} twice this week
pv-b2|{first} touched this area before, loop them in
pv-b2|maybe {first} can take a look
pv-b2|{first} knows the history here
pv-end|sounds good, let's do that
pv-end|yep agreed
pv-end|will keep an eye on it
md-root|{key} is merged on staging: {plain}
md-root|heads up on {key}, {plain}
md-root|sharing progress on {key}: {plain}
md-reply|thanks, I'll test it tomorrow
md-reply|nice, looks right to me
md-reply|great, will sign off after I try it
md-late|any news on the thing from earlier this week?
md-late|circling back on what we were discussing, is it out yet?
md-late|following up on the earlier one, did anyone confirm?
md-late|checking in again about that change, any blockers?
md-late-cue|following up on the {obj} work from before, is it out?
md-late-cue|still waiting on the {obj} change we talked about
md-late-reply|not yet, I'll let you know
md-late-reply|should be soon
md-late-reply|checking now
md-late-last|ok one more nudge on the same item, customers are asking
md-late-last|did that finally go out?
md-late-last|asking again about the earlier change
pp-root|{plain}, who is handling that?
pp-root|we need to {plain}, is somebody on it?
pp-root|quick question about work to {plain}, where does it stand?
pp-reply|I mean the one {qual}, not the others
pp-reply|just the variant {qual}
pp-reply|the thing {qual}, yes
rl-title|Release {n}
rl-title|Ship batch {n}
rl-root|going out tonight: {list}
rl-root|release train is rolling with: {list}
rl-root|deploying these together: {list}
rl-reply|thanks, I'll watch the dashboards
rl-reply|all of them go in one deploy?
rl-reply|ok shout if anything regresses
rl-pr-body|Bundles:~{lines}
rl-pr-body|Contents of this release:~{lines}
ng-chat|anyone want to grab lunch at 12:30?
ng-chat|the coffee machine on three is broken again
ng-chat|reminder: all-hands moves to 4pm
ng-chat|happy friday everyone
ng-chat|who has the spare laptop charger?
ng-chat|team offsite survey is open until Wednesday
ng-reply|count me in
ng-reply|lol same
ng-reply|thanks for flagging
ng-reply|can't make it, sorry
ng-near|reminder: the {obj} deep-dive is Thursday at 3pm, bring questions
ng-near|can someone add {obj} to the roadmap doc agenda?
ng-near|booking a room for the {obj} brainstorm, who is joining?
ng-near-reply|I'll be there
ng-near-reply|added it to the agenda
ng-near-reply|not a fan of that slot but ok
`;
