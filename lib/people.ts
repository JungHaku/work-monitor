export const PEOPLE = ['haku', 'sohei'] as const;
export type Person = (typeof PEOPLE)[number];

export function isPerson(value: string): value is Person {
  return (PEOPLE as readonly string[]).includes(value);
}
