/** Costumes change looks only: the simulation never learns which one is worn. */
export const COSTUME_IDS = ['hot-dog', 'pickle'] as const;
export type CostumeId = (typeof COSTUME_IDS)[number];

export const DEFAULT_COSTUME: CostumeId = 'hot-dog';

export const COSTUME_LABELS: Readonly<Record<CostumeId, string>> = {
  'hot-dog': 'Hot dog',
  pickle: 'Pickle',
};
