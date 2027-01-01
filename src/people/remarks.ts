import type { PersonKind } from './person';

/** Said by people in mid-air, in this order, then again from the start. */
export const FLYING_REMARKS: Readonly<Record<PersonKind, readonly string[]>> = {
  kid: [
    'AGAIN! AGAIN!',
    'Best recess EVER!',
    'Tell my mom I’m an astronaut!',
    'Is this gym class?!',
    'BOING! I’m made of rubber!',
    'My homework is up here too!',
    'Ten out of ten! Would fly again!',
    'I can see the cafeteria from here!',
    'Look, no hands! No feet, either!',
    'Do my brother next!',
    'I call the window seat!',
    'Does this count as flying?',
  ],
  adult: [
    'This is NOT a bike lane!',
    'I’m too old to be a frisbee!',
    'My coffee! It’s above me now!',
    'I have a meeting at three!',
    'Did I leave the oven on?!',
    'I pay taxes for this sidewalk!',
    'Honey, start the caaaaar!',
    'I JUST ironed this shirt!',
    'Hit by a HOT DOG?! …Or whatever that is!',
    'My step counter is going crazy!',
    'So THIS is what yoga was for!',
    'I was told this was a quiet town!',
  ],
};

/** Read out before a remark by screen readers. */
export const SPEAKER_NAMES: Readonly<Record<PersonKind, string>> = { kid: 'Kid', adult: 'Parent' };
