# Follow-up questions

Questions from the updates of 2027-01-01. Nothing waits for an answer; the choice made so far is in brackets.

## Road lines

1. Real wide streets sometimes have a turning lane in the middle, between two yellow lines. Should any street in town get one (no: all
   have a double yellow line)?

## Speed

2. 50 km/h is 31 mph, which is fast for a scooter but slow for a car. Does it feel right now, or should the scooter really go faster (no:
   same top speed, only the view changed)? It is one number, `maxSpeed` in `src/config/gameConfig.ts`, but jumps and ramps get longer too.
3. Should the game show mph, as signs in New Hampshire do (no: km/h as before)?

## Sound on iPhones

4. Can your friend repeat the steps in [mobile-verification.md](testing/mobile-verification.md#sound-on-an-iphone)? What went wrong for them: no
   sound at all, or sound that stopped? Nobody has tried the fixes on a real iPhone yet.
5. The game is now heard with the silent switch on, and stops music from other apps while it has sound (yes: otherwise silence looks like a
   defect). Should it rather stay silent like most games from the App Store?

## The lady and her dog

6. Is Biscuit the right name for the dog (invented; the lady is now Auntie Mai), and should the lady look or talk like somebody in particular? A public website
   should not make fun of a neighbor who could recognize themselves.
7. Auntie Mai now earns 250 points like every other adult, since you asked for points for adults. Should she (yes), and the dog (no)?
8. Should they be solid, so that the rider crashes (no: the rider rides on while they fly)?

## Tricks

9. Holding forwards in the air now does a front flip. Until now it did a tailwhip, which needs released controls from now on. Is that fine,
   or should the front flip be on something else (for example, a double tap)?

## Swapped touch controls

10. Should the score and the pause button change sides too (no: only the stick and Jump do)?

## Families and kids

11. Are six families enough, and are they in the right places (four along the main street, one by the school, one downtown)?
12. The kids play on the big lawn southwest of the school. Did you mean that one, or another field?
13. Points are paid for every hit, also for the same person once they are back on their feet after about 4 seconds. Should everybody pay only
    once per ride instead (no)?
14. Combos multiply these points like all others: a kid within 4 seconds after a landed trick pays 2,000. Should people always pay exactly
    1,000 and 250 (no)?
15. The website is public, and the lawn belongs to a real school that people in town will recognize, although the game does not name it.
    Should the kids play on an invented field instead (no: you asked for the school's field)?

## Honks

16. Drivers now honk every 3 seconds while you are in their way. Is that funny or annoying after a long ride (funny)?

## Gas cans, beer and kiwis

17. Should objects to pick up also pay points (no)?
18. A gas can opens the throttle by itself for its 5 seconds; only the brake stops it. Should it wait for the throttle instead (no)?
19. Beer suits adults. If children play, should it become root beer, or go away with a setting (no: beer, as you asked)?
20. The kiwi is the fruit. Did you mean the bird (no)?
21. Should people or vehicles react to what the rider leaves behind, for example by slipping (no)?
