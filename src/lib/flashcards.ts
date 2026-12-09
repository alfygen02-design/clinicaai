export type Flashcard = {
  id: string;
  front: string;
  back: string;
  topic: string;
  box: number; // 0 = new or missed, higher = known better
  due: number; // time (ms) when the card should be studied again
  createdAt: number;
};

export const STORAGE_KEY = "clinicaai.flashcards.v1";
export const EMPTY_DECK: Flashcard[] = [];

// Days until a card comes back, by box.
export const INTERVAL_DAYS = [0, 1, 3, 7, 14, 30];
const DAY_MS = 86_400_000;

export function newCardId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

export function isDue(card: Flashcard, now: number): boolean {
  return card.due <= now;
}

export function nextState(card: Flashcard, knewIt: boolean, now: number): Flashcard {
  const box = knewIt ? Math.min(card.box + 1, INTERVAL_DAYS.length - 1) : 0;
  return { ...card, box, due: now + INTERVAL_DAYS[box] * DAY_MS };
}