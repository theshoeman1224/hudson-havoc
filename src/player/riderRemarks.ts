/** Speaker id and spoken name of the rider. */
export const RIDER_ID = 'rider';
export const RIDER_NAME = 'You';

/** What the rider says on each occasion, in this order, then again from the start. */
export const RIDER_REMARKS = {
  beer: [
    'Never drink and drive! …Does a scooter count?',
    'Officer, it has a KICKSTAND. How bad can it be?',
    'I’m not wobbling. The street is wobbling.',
    'Drink responsibly. Scoot irresponsibly.',
    'Don’t worry, the scooter is driving. I’m just the topping.',
    'Friends don’t let friends drink and scoot!',
    'My designated driver has two wheels and no opinion.',
    'License and registration? Sir, this is a TOY.',
  ],
  poop: [
    'Kiwi: three grams of fiber. Zero mercy.',
    'Don’t look back. Never look back.',
    'Fertilizer delivery! No signature required!',
    'The scooter feels so much lighter now!',
    'That was NOT in the owner’s manual!',
    'I’d stop and bag it, but I have no pockets.',
    'That kiwi had a plan all along.',
    'If anybody asks, it was the dog!',
  ],
} as const satisfies Readonly<Record<string, readonly string[]>>;
export type RiderOccasion = keyof typeof RIDER_REMARKS;
