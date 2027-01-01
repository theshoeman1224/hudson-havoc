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
