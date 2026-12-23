"""Runs inside Blender (started by scripts/blender.mjs): sets up an empty studio, calls build(stage) of the
project's scene.py and renders the frames. The agent writes only scene.py; anything stage does not offer is
done there with bpy directly."""
import importlib.util
import json
import math
import sys

import bpy
from mathutils import Vector


def rgba(color, alpha=1.0):
    """'#rrggbb' as the linear colour Blender works with."""
    channels = [int(color.lstrip("#")[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in channels) + (alpha,)


class Stage:
    def __init__(self, options):
        self.options = options
        self.width, self.height = options["width"], options["height"]
        self.portrait = self.height > self.width
        self.fps = options["fps"]
        self.duration = 5.0
        self.scene = bpy.context.scene
        for item in list(bpy.data.objects):
            bpy.data.objects.remove(item, do_unlink=True)
        self.scene.render.resolution_x, self.scene.render.resolution_y = self.width, self.height
        self.scene.render.resolution_percentage = 100
        self.scene.render.fps = self.fps
        self.world("#0f1216", 0.35)

    # --- time -------------------------------------------------------------------------------------------------
    def frame(self, seconds):
        return 1 + seconds * self.fps

    def key(self, target, path, keys, ease="smooth"):
        """keys: [(seconds, value), ...]. ease: smooth (slow at both ends) or linear (wheels, constant turning)."""
        edit = bpy.context.preferences.edit
        edit.keyframe_new_interpolation_type = "LINEAR" if ease == "linear" else "BEZIER"
        for seconds, value in keys:
            setattr(target, path, value)
            target.keyframe_insert(path, frame=self.frame(seconds))
        return target

    # --- look -------------------------------------------------------------------------------------------------
    def world(self, color, strength=1.0):
        world = self.scene.world or bpy.data.worlds.new("World")
        self.scene.world = world
        if world.node_tree is None:
            world.use_nodes = True
        background = next(node for node in world.node_tree.nodes if node.type == "BACKGROUND")
        background.inputs["Color"].default_value = rgba(color)
        background.inputs["Strength"].default_value = strength

    def material(self, color="#cccccc", rough=0.5, metal=0.0, glass=0.0, glow=0.0, clearcoat=0.0):
        material = bpy.data.materials.new("Material")
        if material.node_tree is None:
            material.use_nodes = True
        shader = next(node for node in material.node_tree.nodes if node.type == "BSDF_PRINCIPLED")
        values = {"Base Color": rgba(color), "Roughness": rough, "Metallic": metal, "Transmission Weight": glass,
                  "Emission Color": rgba(color), "Emission Strength": glow, "Coat Weight": clearcoat}
        for name, value in values.items():
            if name in shader.inputs:
                shader.inputs[name].default_value = value
        if glass and hasattr(material, "use_raytrace_refraction"):
            material.use_raytrace_refraction = True
        return material

    # --- things ------------------------------------------------------------------------------------------------
    def _finish(self, material, bevel=0.0, smooth=False):
        item = bpy.context.object
        if material:
            item.data.materials.append(material)
        if smooth:
            bpy.ops.object.shade_smooth()
        if bevel:
            modifier = item.modifiers.new("Bevel", "BEVEL")
            modifier.width, modifier.segments = bevel, 3
        return item

    def box(self, at=(0, 0, 0), size=(1, 1, 1), material=None, bevel=0.03):
        bpy.ops.mesh.primitive_cube_add(size=1, location=at)
        bpy.context.object.scale = size
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        return self._finish(material, bevel)

    def ball(self, at=(0, 0, 0), radius=0.5, material=None):
        bpy.ops.mesh.primitive_uv_sphere_add(radius=radius, location=at, segments=64, ring_count=32)
        return self._finish(material, smooth=True)

    def cylinder(self, at=(0, 0, 0), radius=0.5, height=1.0, material=None, bevel=0.02, sides=96):
        bpy.ops.mesh.primitive_cylinder_add(radius=radius, depth=height, location=at, vertices=sides)
        return self._finish(material, bevel)

    def ring(self, at=(0, 0, 0), radius=1.0, thickness=0.05, material=None):
        bpy.ops.mesh.primitive_torus_add(major_radius=radius, minor_radius=thickness, location=at, major_segments=128)
        return self._finish(material, smooth=True)

    def tube(self, points, thickness=0.05, material=None):
        """A pipe or wire through the points; animate item.data.bevel_factor_end from 0 to 1 to let it grow."""
        curve = bpy.data.curves.new("Tube", "CURVE")
        curve.dimensions, curve.bevel_depth, curve.bevel_resolution, curve.use_fill_caps = "3D", thickness, 6, True
        spline = curve.splines.new("BEZIER")
        spline.bezier_points.add(len(points) - 1)
        for point, position in zip(spline.bezier_points, points):
            point.co = position
            point.handle_left_type = point.handle_right_type = "AUTO"
        item = bpy.data.objects.new("Tube", curve)
        self.scene.collection.objects.link(item)
        if material:
            curve.materials.append(material)
        return item

    def text(self, words, at=(0, 0, 0), size=0.6, material=None, depth=0.03, font=None, stand=True):
        """3D writing, centred. font: path of a .ttf/.otf; the built-in font has the Turkish letters."""
        bpy.ops.object.text_add(location=at, rotation=(math.pi / 2, 0, 0) if stand else (0, 0, 0))
        item = bpy.context.object
        item.data.body, item.data.size, item.data.extrude = words, size, depth
        item.data.align_x, item.data.align_y = "CENTER", "CENTER"
        if font:
            item.data.font = bpy.data.fonts.load(font)
        if material:
            item.data.materials.append(material)
        return item

    def floor(self, color="#2a2d33", rough=0.6, wall=True):
        """A floor that bends up into a back wall, so no horizon line shows."""
        rows = [(-30.0, 0.0), (8.0, 0.0)] + [(8 + 4 * math.sin(a), 4 - 4 * math.cos(a)) for a in (i * math.pi / 32 for i in range(1, 17))] + [(12.0, 40.0)]
        if not wall:
            rows = [(-60.0, 0.0), (60.0, 0.0)]
        vertices = [(x, y, z) for y, z in rows for x in (-60, 60)]
        faces = [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(len(rows) - 1)]
        mesh = bpy.data.meshes.new("Floor")
        mesh.from_pydata(vertices, [], faces)
        mesh.materials.append(self.material(color, rough))
        for face in mesh.polygons:
            face.use_smooth = True
        item = bpy.data.objects.new("Floor", mesh)
        self.scene.collection.objects.link(item)
        return item

    # --- light and camera --------------------------------------------------------------------------------------
    def light(self, at, target=(0, 0, 0), power=600, size=2.0, color="#ffffff", kind="AREA"):
        """kind: AREA (soft box), SPOT, POINT, or SUN (power about 1 to 5)."""
        data = bpy.data.lights.new("Light", kind)
        data.energy, data.color = power, rgba(color)[:3]
        if kind == "AREA":
            data.size = size
        elif kind == "SUN":
            data.angle = math.radians(size)
        else:
            data.shadow_soft_size = size
        item = bpy.data.objects.new("Light", data)
        self.scene.collection.objects.link(item)
        item.location = at
        item.rotation_euler = (Vector(target) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
        return item

    def studio(self, power=1.0, key="#fff1dd", fill="#cfe0ff"):
        """Three soft boxes: a warm key from the left, a cool fill from the right, a rim from behind."""
        self.light((-5, -5, 6), (0, 0, 1), 900 * power, 3, key)
        self.light((6, -4, 3), (0, 0, 1), 250 * power, 4, fill)
        self.light((2, 6, 5), (0, 0, 1), 700 * power, 2, "#ffffff")

    def camera(self, moves, target=(0, 0, 1), lens=50, blur=None):
        """moves: one position or [(seconds, position), ...]. target: one position or the same kind of list.
        blur: f-stop of the depth of field (2.8 is soft), focused on the target."""
        aim = bpy.data.objects.new("Aim", None)
        data = bpy.data.cameras.new("Camera")
        item = bpy.data.objects.new("Camera", data)
        for new in (aim, item):
            self.scene.collection.objects.link(new)
        for thing, value in ((item, moves), (aim, target)):
            if isinstance(value, list):
                self.key(thing, "location", value)
            else:
                thing.location = value
        track = item.constraints.new("TRACK_TO")
        track.target, track.track_axis, track.up_axis = aim, "TRACK_NEGATIVE_Z", "UP_Y"
        # The same field of view in height for 16:9 and 9:16 keeps a standing subject in the frame.
        data.sensor_fit, data.sensor_height, data.lens = "VERTICAL", 20.25, lens
        if blur:
            data.dof.use_dof, data.dof.focus_object, data.dof.aperture_fstop = True, aim, blur
        self.scene.camera = item
        return item


def use_graphics_card(scene):
    preferences = bpy.context.preferences.addons.get("cycles")
    if not preferences:
        return "CPU"
    preferences = preferences.preferences
    for kind in ("OPTIX", "CUDA", "HIP", "METAL", "ONEAPI"):
        try:
            preferences.compute_device_type = kind
            preferences.get_devices()
        except (TypeError, AttributeError, RuntimeError):
            continue
        cards = [device for device in preferences.devices if device.type == kind]
        if cards:
            for device in preferences.devices:
                device.use = device.type == kind
            scene.cycles.device = "GPU"
            return kind
    return "CPU"


def set_engine(scene, options):
    render = scene.render
    if options["engine"] == "cycles":
        render.engine = "CYCLES"
        scene.cycles.samples = options["samples"]
        scene.cycles.use_denoising = True
        scene.cycles.use_adaptive_sampling = True
        scene.cycles.max_bounces = 8
        print(f"OFFICE engine cycles {use_graphics_card(scene)}", flush=True)
        return
    for name in ("BLENDER_EEVEE_NEXT", "BLENDER_EEVEE"):  # 4.2 to 4.5 use the first name, other versions the second
        try:
            render.engine = name
            break
        except TypeError:
            continue
    if hasattr(scene.eevee, "taa_render_samples"):
        scene.eevee.taa_render_samples = options["samples"]
    if hasattr(scene.eevee, "use_raytracing"):
        scene.eevee.use_raytracing = True
    print("OFFICE engine eevee", flush=True)


def main():
    with open(sys.argv[sys.argv.index("--") + 1], encoding="utf-8") as file:
        options = json.load(file)
    stage = Stage(options)
    spec = importlib.util.spec_from_file_location("office_scene", options["scene"])
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    stage.duration = float(getattr(module, "DURATION", stage.duration))
    module.build(stage)
    scene = stage.scene
    if scene.camera is None:
        raise SystemExit("scene.py has no camera: call stage.camera(...)")
    set_engine(scene, options)
    render = scene.render
    render.use_motion_blur = bool(getattr(module, "MOTION_BLUR", False))
    render.image_settings.file_format = "PNG"
    render.image_settings.color_mode = "RGB"
    if options.get("still") is not None:
        scene.frame_set(int(round(stage.frame(min(options["still"], stage.duration)))))
        render.filepath = options["out"]
        bpy.ops.render.render(write_still=True)
        return
    scene.frame_start, scene.frame_end = 1, max(1, round(stage.duration * stage.fps))
    print(f"OFFICE frames {scene.frame_end}", flush=True)
    # Frames that exist are kept: a render that was stopped goes on where it was.
    render.use_overwrite = False
    render.use_placeholder = False
    render.filepath = options["out"] + "/f"
    bpy.ops.render.render(animation=True)
    print("OFFICE done", flush=True)


main()
