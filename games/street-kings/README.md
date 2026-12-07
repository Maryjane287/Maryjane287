# Street Kings

3D street fighting game for YouTube Playables (portrait, three.js).
Real fighters and motion capture from Adobe Mixamo (free for commercial use in games).

- Mortal Kombat feel: punch chain (jab, cross, hook, uppercut), kick chain (kick, roundhouse), specials,
  knockdowns and get-ups, best-of-3 duels, "FINISH HIM!" cinematic finisher.
- GTA feel: six gang turfs, cash for knockouts, wanted stars that bring the SWAT team, gym upgrades, daily street bonus.

`tools/` converts Mixamo FBX downloads: FBX2glTF, then `proc.mjs` (anim -> three.js clip JSON with root motion
stripped, char -> 512px textures) and `squeeze.mjs` (meshopt). Output goes to `models/`.

## Motion capture credits
Some fight moves (boxer guard, jab, cross, front kick, roundhouse, side kick, fall) are real motion capture from the
CMU Graphics Lab Motion Capture Database (mocap.cs.cmu.edu), created with funding from NSF EIA-0196217, in the BVH
conversion by Bruce Hahne. Free to use for any purpose. Retargeted onto the Mixamo fighters with `_rt/rt.html`.
