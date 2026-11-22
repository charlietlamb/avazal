const NAME = /, \{name\}/;

export const GREETINGS = [
  "Time to lock in, {name}?",
  "What do you need, {name}?",
  "How we feeling, {name}?",
  "What’s on your mind, {name}?",
  "Where we headed, {name}?",
  "Where we dropping, {name}?",
  "What’s the move, {name}?",
  "What are we cooking, {name}?",
  "What’s the play, {name}?",
  "Where to, {name}?",
  "What’s next, {name}?",
  "Back at it, {name}?",
  "What we working on, {name}?",
  "Who we talking to, {name}?",
] as const;

export const pickGreeting = (previous: string | null, random: number) => {
  const pool = GREETINGS.filter((greeting) => greeting !== previous);
  return pool[Math.floor(random * pool.length)] ?? GREETINGS[0];
};

export const fillGreeting = (greeting: string, name: string | null) =>
  greeting.replace(NAME, name ? `, ${name}` : "");

const chosen = new Map<string, string>();
let previous: string | null = null;

export const greetingFor = (tab: string, random = Math.random) => {
  const known = chosen.get(tab);
  if (known !== undefined) {
    return known;
  }
  previous = pickGreeting(previous, random());
  chosen.set(tab, previous);
  return previous;
};
