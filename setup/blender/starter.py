# A Blender scene of Channel Office. Look at one frame:  npm run blender -- still <project> <out.png> --at 2
# Make the clip:                                          npm run blender -- build <project> <assets/NN.mp4>
# Units are metres, Z is up, the camera looks along +Y. Read setup/guides/blender.md for what stage offers.
import math

import bpy

DURATION = 5  # seconds, at least as long as the scene in the video


def build(stage):
    stage.floor("#23272e")
    stage.studio()

    # TODO: replace this with the thing the sentence is about.
    metal = stage.material("#c98a3b", rough=0.25, metal=1.0)
    subject = stage.ring(at=(0, 0, 1.2), radius=0.8, thickness=0.16, material=metal)
    subject.rotation_euler.x = math.pi / 2
    stage.key(subject, "rotation_euler", [(0, (math.pi / 2, 0, 0)), (DURATION, (math.pi / 2, 0, math.pi))])

    stage.camera([(0, (3.2, -6.5, 2.4)), (DURATION, (-1.5, -6.0, 1.6))], target=(0, 0, 1.2), lens=45, blur=4)
