import type { PickupKind } from '../pickups/pickup';

/** Speaker id and spoken name of the rider. */
export const RIDER_ID = 'rider';
export const RIDER_NAME = 'You';

/** What the rider says after taking something, in this order, then again from the start. */
export const PICKUP_REMARKS: Readonly<Partial<Record<PickupKind, readonly string[]>>> = {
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
};
