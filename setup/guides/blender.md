# Blender scenes (off by default)

Only when the user asks for Blender in so many words. Three.js is the normal way for 3D: it needs no installation and is much faster. Blender gives real glass, soft light and depth of field, and needs Blender 4.2 or newer on the computer (`npm run blender -- check`).

1. `npm run blender -- start <project>` writes `scene.py` with one function `build(stage)`.
2. `npm run blender -- still <project> <out.png> --at 2 --size 540`, open the picture, fix, repeat.
3. `npm run blender -- build <project> "<video folder>/assets/NN.mp4"`. If it is stopped, the same command goes on from the finished frames.

`stage` offers `material(color, rough, metal, glass, glow)`, `box`, `ball`, `cylinder`, `ring`, `tube`, `text`, `floor`, `light`, `studio`, `world`, `camera(moves, target, lens, blur)` and `key(thing, path, [(second, value), ...])`; for the rest use `bpy`. `--engine eevee` (default) is fast on a graphics card, `cycles` is the realistic and slow one. No downloaded .blend files, brands or known characters.
