import {ClassType, Modes, type ClassTypeValue} from './constants';

export interface TrainingExample {
  round: number;
  index: number;
  label: ClassTypeValue;
}

export interface ActivityProgress {
  seed: number;
  round: number;
  index: number;
  scene: number;
  word: string | null;
  question: string | null;
  examples: TrainingExample[];
  guideDismissals: string[];
  showRecallFish: boolean;
}

export function readSaved<T>(key: string): T | undefined {
  try {
    const value = localStorage.getItem(key);
    return value === null ? undefined : JSON.parse(value);
  } catch {
    return undefined;
  }
}

export function writeSaved(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage may be disabled or full.
  }
}

export const isSavedScene = (scene: number | null): scene is number =>
  scene === Modes.Words ||
  scene === Modes.Training ||
  scene === Modes.Predicting ||
  scene === Modes.Pond;

export function readProgress(key: string): ActivityProgress | undefined {
  const saved = readSaved<ActivityProgress>(key);
  if (
    saved &&
    Number.isInteger(saved.seed) &&
    Number.isSafeInteger(saved.round) &&
    saved.round >= -1 &&
    Number.isSafeInteger(saved.index) &&
    saved.index >= 0 &&
    isSavedScene(saved.scene) &&
    (saved.word === null || typeof saved.word === 'string') &&
    (saved.question === null || typeof saved.question === 'string') &&
    typeof saved.showRecallFish === 'boolean' &&
    Array.isArray(saved.guideDismissals) &&
    saved.guideDismissals.every(id => typeof id === 'string') &&
    Array.isArray(saved.examples) &&
    saved.examples.every(
      example =>
        example &&
        Number.isSafeInteger(example.round) &&
        example.round >= 0 &&
        example.round <= saved.round &&
        Number.isSafeInteger(example.index) &&
        example.index >= 0 &&
        (example.label === ClassType.Like ||
          example.label === ClassType.Dislike),
    )
  ) {
    return saved;
  }
}

export function activityRandom(
  seed: number | null,
  round: number,
  batch: number,
) {
  if (seed === null) {
    return undefined;
  }

  let value =
    seed ^ Math.imul(round + 1, 0x9e3779b1) ^ Math.imul(batch + 1, 0x85ebca6b);
  return () => {
    // Mulberry32 gives the same item sequence when a saved activity is reopened.
    value = (value + 0x6d2b79f5) | 0;
    let mixed = Math.imul(value ^ (value >>> 15), value | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  };
}
