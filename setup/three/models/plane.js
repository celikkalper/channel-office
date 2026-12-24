// A plain passenger plane, 34 m long. Our own drawing.
//   const plane = createPlane({ colors: { body: '#f4f2ec', accent: '#c9301f' } });
//   scene.add(plane.group);
//   in st.start: plane.pose(t, { mode: 'fly', gear: 0 });    modes: fly, still; gear: 1 wheels out, 0 wheels in
// Its nose looks towards +Z and with the wheels out it stands on y = 0. Place, move and turn plane.group; pose() only moves its parts.
// It is big: use createPhysicalWorld(name, { shadowSpan: 45 }) and a camera 45 metres away, or plane.group.scale.setScalar(0.1) for a model on a table.
import * as THREE from 'three';

const TAU = Math.PI * 2;

export function createPlane(options = {}) {
  const colors = { body: '#e9e6de', belly: '#a9afb6', accent: '#b3271a', glass: '#1d2a36', metal: '#9aa1a8', tire: '#23262a', ...options.colors };
  const paint = (color, extra = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.38, clearcoat: 0.5, clearcoatRoughness: 0.35, ...extra });
  const materials = {
    body: paint(colors.body), wing: paint(colors.belly), accent: paint(colors.accent),
    glass: new THREE.MeshStandardMaterial({ color: colors.glass, roughness: 0.15, metalness: 0.4 }),
    metal: new THREE.MeshStandardMaterial({ color: colors.metal, roughness: 0.35, metalness: 0.8 }),
    dark: new THREE.MeshStandardMaterial({ color: colors.tire, roughness: 0.85 }),
  };
  const group = new THREE.Group();
  const body = new THREE.Group(); // rocks gently in the air
  group.add(body);
  const add = (geometry, material, [x, y, z] = [0, 0, 0], parent = body) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  // Fuselage: a turned profile, the tail cone bends up
  const radius = 1.95;
  const profile = [[0.02, -17], [0.35, -16.6], [0.8, -14.5], [1.45, -10.5], [radius, -6], [radius, 11], [1.8, 13.4], [1.35, 15.4], [0.75, 16.6], [0.02, 17]];
  const curve = new THREE.SplineCurve(profile.map(([x, y]) => new THREE.Vector2(x, y)));
  const hull = new THREE.LatheGeometry(curve.getPoints(80).map((point) => new THREE.Vector2(Math.max(0.01, Math.min(radius, point.x)), point.y)), 48);
  hull.rotateX(Math.PI / 2);
  const place = hull.attributes.position;
  for (let index = 0; index < place.count; index += 1) {
    const back = Math.max(0, -6 - place.getZ(index)) / 11;
    place.setY(index, place.getY(index) + back * back * 1.25);
  }
  hull.computeVertexNormals();
  add(hull, materials.body);

  // Windows and doors
  const windowShape = new THREE.CapsuleGeometry(0.12, 0.16, 4, 10);
  const windows = new THREE.InstancedMesh(windowShape, materials.glass, 60);
  const spot = new THREE.Object3D();
  for (let index = 0; index < 60; index += 1) {
    const side = index % 2 ? 1 : -1;
    spot.position.set(side * (radius - 0.09), 0.45, 11 - Math.floor(index / 2) * 0.58);
    spot.updateMatrix();
    windows.setMatrixAt(index, spot.matrix);
  }
  body.add(windows);
  const cockpit = add(new THREE.SphereGeometry(1, 32, 16), materials.glass, [0, 0.98, 14.55]);
  cockpit.scale.set(1.16, 0.56, 1.05);

  // Wings, tailplanes and fin: flat shapes with a rounded edge
  const blade = (points, depth, material, position, mirrored = false) => {
    const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(mirrored ? -x : x, y)));
    const geometry = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: depth * 0.45, bevelSize: depth * 0.6, bevelSegments: 4 });
    geometry.translate(0, 0, -depth / 2);
    return add(geometry, material, position);
  };
  for (const mirrored of [false, true]) {
    const side = mirrored ? -1 : 1;
    const wing = blade([[0, 4.2], [16.4, -4.4], [16.4, -5.8], [5.6, -2.6], [0, -2.6]], 0.26, materials.wing, [side * 1.2, -0.95, 0.6], mirrored);
    wing.rotation.order = 'ZXY';
    wing.rotation.set(Math.PI / 2, 0, side * 0.09);
    const winglet = blade([[0, 0], [-1.3, 0], [-1.7, 1.9], [-1.0, 1.9]], 0.1, materials.accent, [side * 17.55, 0.55, -3.9]);
    winglet.rotation.y = -Math.PI / 2;
    const stabilizer = blade([[0, 1.5], [5.6, -1.4], [5.6, -2.2], [0, -1.1]], 0.16, materials.wing, [side * 0.5, 1.35, -14.4], mirrored);
    stabilizer.rotation.x = Math.PI / 2;
  }
  const fin = blade([[2.6, 0], [-1.9, 5.6], [-3.6, 5.6], [-2.5, 0]], 0.2, materials.accent, [0, 1.5, -13.3]);
  fin.rotation.y = -Math.PI / 2;

  // Engines under the wings
  const fans = [];
  for (const side of [-1, 1]) {
    const engine = new THREE.Group();
    engine.position.set(side * 5.9, -1.9, 2.4);
    body.add(engine);
    const shell = [[0.84, -1.9], [1.1, -0.6], [1.18, 0.7], [1.08, 1.7], [0.94, 1.78], [0.9, 1.4]].map(([x, y]) => new THREE.Vector2(x, y));
    const cowl = new THREE.LatheGeometry(new THREE.SplineCurve(shell).getPoints(30), 36);
    cowl.rotateX(Math.PI / 2);
    add(cowl, materials.body, [0, 0, 0], engine).material.side = THREE.DoubleSide;
    const cone = add(new THREE.ConeGeometry(0.55, 1.5, 24), materials.metal, [0, 0, -2.2], engine);
    cone.rotation.x = -Math.PI / 2;
    add(new THREE.CircleGeometry(0.93, 32), materials.dark, [0, 0, 1.1], engine);
    const back = add(new THREE.CircleGeometry(0.86, 32), materials.dark, [0, 0, -1.7], engine);
    back.rotation.y = Math.PI;
    const fan = new THREE.Group();
    fan.position.z = 1.2;
    engine.add(fan);
    for (let index = 0; index < 12; index += 1) {
      const vane = add(new THREE.BoxGeometry(0.13, 0.86, 0.04), materials.metal, [0, 0, 0], fan);
      vane.geometry.translate(0, 0.45, 0);
      vane.rotation.set(0, 0.5, (index / 12) * TAU, 'ZYX');
    }
    const spinner = add(new THREE.SphereGeometry(0.24, 20, 12), materials.metal, [0, 0, 0.04], fan);
    spinner.scale.z = 1.5;
    fans.push(fan);
    add(new THREE.BoxGeometry(0.26, 0.9, 2.6), materials.wing, [side * 5.9, -0.95, 1.4]);
  }

  // Landing gear
  const gears = [[0, 12.2, 0.42], [-2.5, -1.4, 0.55], [2.5, -1.4, 0.55]].map(([x, z, size]) => {
    const leg = new THREE.Group();
    leg.position.set(x, -1.45, z);
    body.add(leg);
    const length = GROUND - 1.45 - size;
    add(new THREE.CylinderGeometry(0.16, 0.16, length, 16), materials.metal, [0, -length / 2, 0], leg);
    for (const side of [-1, 1]) {
      const wheel = add(new THREE.CylinderGeometry(size, size, 0.3, 24), materials.dark, [side * 0.36, -length, 0], leg);
      wheel.rotation.z = Math.PI / 2;
    }
    return leg;
  });

  return {
    group,
    pose(t, { mode = 'fly', gear = mode === 'still' ? 1 : 0 } = {}) {
      const flying = mode === 'fly' ? 1 : 0;
      body.position.y = GROUND + flying * 0.18 * Math.sin((TAU * t) / 4);
      body.rotation.set(flying * 0.012 * Math.sin((TAU * t) / 4 + 1), 0, flying * 0.035 * Math.sin((TAU * t) / 6));
      for (const fan of fans) fan.rotation.z = flying * t * 9;
      for (const leg of gears) { leg.rotation.x = (1 - gear) * 1.5; leg.visible = gear > 0.02; }
    },
  };
}

const GROUND = 4.3; // metres from the ground to the middle of the hull, wheels out
