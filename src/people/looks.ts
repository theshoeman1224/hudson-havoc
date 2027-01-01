import type { PersonKind } from './person';

export type HairStyle =
  'short' | 'long' | 'bun' | 'pigtails' | 'curly' | 'cap' | 'propeller' | 'bald';

/** How somebody looks. All of them are invented. Colors are `#rrggbb`. */
export interface Look {
  readonly kind: PersonKind;
  readonly skin: string;
  readonly hair: string;
  readonly style: HairStyle;
  readonly top: string;
  readonly bottom: string;
  readonly shoes: string;
  /** Caps and propeller hats have a color of their own. */
  readonly hat?: string;
  readonly extras?: readonly ('beard' | 'glasses' | 'skirt' | 'backpack' | 'stripes')[];
}

const PALE = '#f6cfb0';
const TAN = '#dfa679';
const BROWN = '#a56b43';
const DARK = '#6e4529';

/** Several people may share a look, and then also a draw call. */
export const LOOKS = {
  'dad-plaid': {
    kind: 'adult',
    skin: PALE,
    hair: '#6b4427',
    style: 'short',
    top: '#b5403a',
    bottom: '#3c4f76',
    shoes: '#f1efe8',
    extras: ['beard', 'stripes'],
  },
  'dad-cap': {
    kind: 'adult',
    skin: BROWN,
    hair: '#241a16',
    style: 'cap',
    hat: '#2f5d8a',
    top: '#f2c230',
    bottom: '#8a7a5c',
    shoes: '#3a3f47',
  },
  'dad-bald': {
    kind: 'adult',
    skin: TAN,
    hair: '#4a3222',
    style: 'bald',
    top: '#3f8f6b',
    bottom: '#c9b68d',
    shoes: '#6b4427',
    extras: ['beard', 'glasses'],
  },
  'mom-bun': {
    kind: 'adult',
    skin: PALE,
    hair: '#c9762e',
    style: 'bun',
    top: '#7a4f9e',
    bottom: '#2b2f3a',
    shoes: '#e4574a',
    extras: ['glasses'],
  },
  'mom-long': {
    kind: 'adult',
    skin: TAN,
    hair: '#2a1d18',
    style: 'long',
    top: '#e8784f',
    bottom: '#3c5f86',
    shoes: '#f1efe8',
    extras: ['skirt'],
  },
  'mom-curly': {
    kind: 'adult',
    skin: DARK,
    hair: '#1d1512',
    style: 'curly',
    top: '#35b0a7',
    bottom: '#f1efe8',
    shoes: '#d9a13a',
  },
  'kid-propeller': {
    kind: 'kid',
    skin: PALE,
    hair: '#d9a13a',
    style: 'propeller',
    hat: '#e4574a',
    top: '#3f8fd2',
    bottom: '#8a5a33',
    shoes: '#e4574a',
  },
  'kid-pigtails': {
    kind: 'kid',
    skin: TAN,
    hair: '#3b2419',
    style: 'pigtails',
    top: '#f08bb0',
    bottom: '#7a4f9e',
    shoes: '#f1efe8',
    extras: ['skirt'],
  },
  'kid-stripes': {
    kind: 'kid',
    skin: DARK,
    hair: '#1d1512',
    style: 'short',
    top: '#f2c230',
    bottom: '#3c4f76',
    shoes: '#58b368',
    extras: ['stripes'],
  },
  'kid-curly': {
    kind: 'kid',
    skin: BROWN,
    hair: '#33201a',
    style: 'curly',
    top: '#58b368',
    bottom: '#e8784f',
    shoes: '#f1efe8',
    extras: ['glasses'],
  },
  'kid-backpack': {
    kind: 'kid',
    skin: PALE,
    hair: '#b4532a',
    style: 'long',
    top: '#e4574a',
    bottom: '#3a3f47',
    shoes: '#3f8fd2',
    extras: ['backpack'],
  },
  'kid-cap': {
    kind: 'kid',
    skin: TAN,
    hair: '#241a16',
    style: 'cap',
    hat: '#58b368',
    top: '#f1efe8',
    bottom: '#b5403a',
    shoes: '#2b2f3a',
    extras: ['stripes'],
  },
} as const satisfies Readonly<Record<string, Look>>;

export type LookId = keyof typeof LOOKS;
