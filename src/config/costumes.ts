/** Cosmetic choices only. The simulation never receives these IDs. */
export const CHARACTER_IDS = ['man', 'woman'] as const;
export type CharacterId = (typeof CHARACTER_IDS)[number];
export const CHARACTER_LABELS: Readonly<Record<CharacterId, string>> = {
  man: 'Man',
  woman: 'Woman',
};

export const COSTUME_IDS = ['hot-dog', 'pickle', 'rocker', 'emo'] as const;
export type CostumeId = (typeof COSTUME_IDS)[number];

export interface Appearance {
  readonly character: CharacterId;
  readonly costume: CostumeId;
}

export const COSTUME_LABELS: Readonly<Record<CostumeId, string>> = {
  'hot-dog': 'Hot dog',
  pickle: 'Pickle',
  rocker: 'Rocker',
  emo: 'Emo',
};
