export interface DemoPerson {
  readonly id: string;
  readonly image: string;
  readonly name: string;
}

const person = (name: string): DemoPerson => ({
  id: `per_${name.toLowerCase()}`,
  image: `/demo/people/${name.toLowerCase()}.jpg`,
  name,
});

export const dan = person("Dan");
export const ines = person("Ines");
export const sarah = person("Sarah");
export const YOU = person("Charlie");
