# 0013 — Switch scooters during a paused ride

2027-01-01. Implemented. Quackzilla’s revised stats were requested by the user.

The player asked for scooters with different acceleration, speed, handling and jump height, including
one deliberately overpowered model. A cosmetic swap alone would leave the controls identical.
Starting a new session on each change would lose the current score and make comparisons harder.

Reuse the existing controller, animation pivots and crash bodies. Swap its handling configuration
and two visible meshes. A change keeps momentum, so a slower model can briefly exceed its target
speed while coasting down. Steering scales at low speed, full speed and in flight. The menu derives
its figures from the same configuration. Pre-render the previews with the existing wardrobe tool
to avoid a second live scene on phones.

Remember the validated scooter ID locally. Keep Classic as the scripted benchmark ride so the route
is repeatable. High jumps can clear the visible test block fence, so extend the collision boundary
above it without changing the view or adding physics bodies.

Quackzilla reaches 150 km/h, above the old 144 km/h threshold for ignoring teleports in traffic.
Use the rider’s recovery state to exclude the move to safety while keeping normal full-speed motion.
