/** Changes when phones and TV apps of different versions can no longer understand each other. */
export const PROTOCOL = 1;

// No vowels, so codes never spell words, and no letters that look alike.
const LETTERS = 'BCDFGHJKLMNPQRSTVWXZ';
export const CODE_LENGTH = 4;

export function newCode(): string {
  return [...crypto.getRandomValues(new Uint8Array(CODE_LENGTH))].map((b) => LETTERS[b % LETTERS.length]).join('');
}

export function cleanCode(text: string): string {
  return [...text.normalize('NFKC').toUpperCase()].filter((c) => LETTERS.includes(c)).slice(0, CODE_LENGTH).join('');
}

/** crypto.randomUUID only exists on secure pages, and at home the page is plain http. */
export function randomId(): string {
  return [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Phones knock on the TV's topic, then talk to it on a topic of their own. */
export const tvTopic = (code: string) => `tv:${code}`;
export const phoneTopic = (code: string, link: string) => `phone:${code}:${link}`;

export type Knock =
  | { k: 'phone'; link: string; protocol: number }
  /** A TV has just opened with this code. An older one steps aside. */
  | { k: 'tv'; id: string };
