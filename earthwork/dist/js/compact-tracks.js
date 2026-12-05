import * as T from 'three';
import { RoundedBoxGeometry } from '../vendor/RoundedBoxGeometry.js';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import { group, mesh, box, beam, sidePlate, batch, material, mats, clamp } from './model.js';

const tau = 2 * Math.PI;
const width = 0.40, gauge = 1.378, web = 0.068, lugHeight = 0.023;
const groundRunY = web / 2 + lugHeight;
// Wheel radii follow the centre of the belt. Both idlers touch the same flat lower run.
const front = { z: -0.99, y: groundRunY + 0.225, r: 0.225 };
const rear = { z: 0.98, y: groundRunY + 0.263, r: 0.263 };
const drive = { z: 0.70, y: 0.755, r: 0.205 };
const rubber = material('#242425', 0.93, 0.015);
const tread = material('#323132', 0.9, 0.015);
const casting = material('#c18b39', 0.66, 0.24);
const wheelRim = material('#42403a', 0.74, 0.35);

// External tangents and circular wraps give both the continuous belt and its moving lugs
// the same path. Distance zero is where a tread first meets the ground at the front idler.
function beltCircuit(wheels) {
  const angles = wheels.map((a, i) => {
    const b = wheels[(i + 1) % wheels.length];
    const dz = b.z - a.z, dy = b.y - a.y;
    return Math.atan2(dy, dz) - Math.acos((a.r - b.r) / Math.hypot(dz, dy));
  });
  const sections = [];
  let length = 0;
  for (let i = 0; i < wheels.length; i++) {
    const next = (i + 1) % wheels.length;
    const a = wheels[i], b = wheels[next], angle = angles[i];
    const z = a.z + a.r * Math.cos(angle), y = a.y + a.r * Math.sin(angle);
    const span = Math.hypot(b.z + b.r * Math.cos(angle) - z, b.y + b.r * Math.sin(angle) - y);
    sections.push({ z, y, angle, r: 0, start: length, end: length + span });
    length += span;
    const sweep = T.MathUtils.euclideanModulo(angles[next] - angle, tau);
    sections.push({ z: b.z, y: b.y, angle, r: b.r, start: length, end: length + sweep * b.r });
    length += sweep * b.r;
  }
  return { sections, length };
}
const circuit = beltCircuit([front, rear, drive]);
const count = 50, pitch = circuit.length / count;
const stagger = pitch * 0.15, blockLength = pitch * 0.68, centerGap = 0.014;
const profile = {
  gauge, width, pitch, contactLength: rear.z - front.z,
  centerZ: (front.z + rear.z) / 2, contactPhase: (rear.z - front.z) / 2,
  imprint(across, along) {
    const s = along - Math.sign(across) * stagger;
    const gap = Math.abs(s - Math.round(s / pitch) * pitch);
    const block = clamp((blockLength / 2 + 0.008 - gap) / 0.016, 0, 1);
    const groove = clamp((Math.abs(across) - centerGap / 2) / 0.009, 0, 1);
    return 46 + 188 * block * groove;
  },
};

function beltContour(offset) {
  const path = new T.Path();
  const first = circuit.sections[0];
  path.moveTo(first.z + offset * Math.cos(first.angle), first.y + offset * Math.sin(first.angle));
  for (const section of circuit.sections) {
    if (!section.r) continue;
    const { z, y, r, angle, start, end } = section;
    path.lineTo(z + (r + offset) * Math.cos(angle), y + (r + offset) * Math.sin(angle));
    path.absarc(z, y, r + offset, angle, angle + (end - start) / r, false);
  }
  return path.getPoints(12);
}
const outline = new T.Shape(beltContour(web / 2));
outline.holes.push(new T.Path(beltContour(-web / 2).reverse()));
const bandGeometry = new T.ExtrudeGeometry(outline, {
  depth: width - 0.012, bevelEnabled: true, bevelThickness: 0.005, bevelSize: 0.003, bevelSegments: 1,
}).translate(0, 0, -(width - 0.012) / 2).rotateY(-Math.PI / 2);

const blockWidth = (width - centerGap - 0.012) / 2;
const blocks = [-1, 1].map((side) =>
  new RoundedBoxGeometry(blockWidth, lugHeight, blockLength, 1, 0.005)
    .translate(side * (blockWidth + centerGap) / 2, (web + lugHeight) / 2, -side * stagger)
);
const treadGeometry = mergeGeometries(blocks);
blocks.forEach((block) => block.dispose());

function placeTread(pad, s) {
  const section = circuit.sections.find((part) => s <= part.end) ?? circuit.sections.at(-1);
  const travel = s - section.start;
  let { z, y, angle } = section;
  if (section.r) {
    angle += travel / section.r;
    z += section.r * Math.cos(angle);
    y += section.r * Math.sin(angle);
  } else {
    z -= travel * Math.sin(angle);
    y += travel * Math.cos(angle);
  }
  pad.position.set(0, y, z);
  pad.rotation.x = Math.PI / 2 - angle;
  pad.updateMatrix();
}

// Axles run across the machine. Offsets measure outwards from the middle of each track.
function disc(parent, side, offset, radius, thickness, mat, segments = 28) {
  const part = mesh(parent, new T.CylinderGeometry(radius, radius, thickness, segments), mat, side * offset);
  part.rotation.z = Math.PI / 2;
  return part;
}
function roller(track, side, z, y, radius, paint) {
  const wheel = group(track, 0, y, z);
  disc(wheel, side, 0, radius, 0.277, wheelRim);
  disc(wheel, side, 0.14, radius * 0.94, 0.022, casting);
  disc(wheel, side, 0.153, radius * 0.78, 0.019, paint);
  disc(wheel, side, 0.166, radius * 0.32, 0.024, casting);
  disc(wheel, side, 0.182, radius * 0.19, 0.017, paint, 8);
}
function driveSprocket(track, side, paint) {
  const sprocket = group(track, 0, drive.y, drive.z);
  sprocket.name = 'Drive sprocket';
  const teeth = [];
  for (let i = 0; i < 14; i++) {
    for (const [phase, radius] of [[0, 0.159], [0.16, 0.189], [0.57, 0.189], [0.77, 0.159]]) {
      const a = tau * (i + phase) / 14;
      teeth.push([radius * Math.cos(a), radius * Math.sin(a)]);
    }
  }
  sidePlate(sprocket, side * 0.05, 0, 0, teeth, 0.125, casting, 0.004);
  disc(sprocket, side, 0.12, 0.145, 0.042, wheelRim);
  disc(sprocket, side, 0.145, 0.126, 0.033, paint);
  disc(sprocket, side, 0.165, 0.070, 0.028, casting);
  disc(sprocket, side, 0.18, 0.045, 0.017, paint);
  for (let i = 0; i < 8; i++) {
    const a = tau * i / 8;
    const bolt = disc(sprocket, side, 0.165, 0.012, 0.014, mats.steel, 6);
    bolt.position.y = 0.099 * Math.sin(a);
    bolt.position.z = 0.099 * Math.cos(a);
  }
  return batch(sprocket);
}
function trackUnit(chassis, side, paint) {
  const track = group(chassis, side * gauge / 2, 0, 0);
  track.name = side < 0 ? 'Left rubber track' : 'Right rubber track';
  const frame = group(track);
  mesh(frame, bandGeometry, rubber);
  roller(frame, side, front.z, front.y, front.r - web / 2, paint);
  roller(frame, side, rear.z, rear.y, rear.r - web / 2, paint);
  const rollerRadius = 0.155;
  for (const z of [-0.60, -0.205, 0.195, 0.59])
    roller(frame, side, z, groundRunY + web / 2 + rollerRadius, rollerRadius, paint);
  sidePlate(frame, side * 0.141, 0, 0, [
    [1.05, 0.31], [0.87, 0.39], [0.61, 0.415], [0.33, 0.48], [-0.61, 0.53],
    [-0.96, 0.47], [-1.08, 0.39], [-1.06, 0.275], [-0.80, 0.275],
    [-0.59, 0.222], [-0.32, 0.25], [0.50, 0.234], [0.71, 0.275], [1.03, 0.235],
  ], 0.056, paint, 0.014);
  // The axle covers stand proud of the carrier. The smaller rollers remain exposed below it.
  for (const wheel of [front, rear]) {
    const cap = group(frame, 0, wheel.y, wheel.z);
    disc(cap, side, 0.179, wheel.r * 0.39, 0.025, casting);
    disc(cap, side, 0.194, wheel.r * 0.31, 0.022, paint);
    disc(cap, side, 0.207, wheel.r * 0.105, 0.013, wheelRim, 6);
  }
  sidePlate(frame, side * 0.18, 0, 0, [
    [0.035, 0.42], [-0.05, 0.452], [-0.56, 0.485],
    [-0.64, 0.448], [-0.61, 0.33], [-0.51, 0.302], [0.008, 0.308],
  ], 0.013, casting, 0.012);
  sidePlate(frame, side * 0.192, 0, 0, [
    [0.018, 0.412], [-0.06, 0.443], [-0.550, 0.474],
    [-0.621, 0.44], [-0.595, 0.34], [-0.50, 0.312], [-0.008, 0.317],
  ], 0.008, paint, 0.006);
  sidePlate(frame, -side * 0.093, 0, 0,
    [[0.75, 0.40], [-0.67, 0.82], [-0.83, 0.76], [-0.72, 0.43], [0.58, 0.30]],
    0.10, mats.black);
  for (const [z, y] of [[-0.79, 0.32], [-0.28, 0.40], [0.047, 0.37], [0.56, 0.426], [0.82, 0.37]])
    beam(frame, [side * 0.173, y, z], [side * 0.204, y, z], 0.015, wheelRim, 0.015, 6);
  batch(frame);
  const sprocket = driveSprocket(track, side, paint);
  const pads = new T.InstancedMesh(treadGeometry, tread, count);
  pads.name = 'Staggered tread blocks';
  pads.castShadow = pads.receiveShadow = true;
  pads.instanceMatrix.setUsage(T.DynamicDrawUsage);
  track.add(pads);
  const pad = new T.Object3D();
  return (distance) => {
    const phase = T.MathUtils.euclideanModulo(distance, pitch);
    for (let i = 0; i < count; i++) {
      placeTread(pad, i * pitch + phase);
      pads.setMatrixAt(i, pad.matrix);
    }
    pads.instanceMatrix.needsUpdate = true;
    sprocket.rotation.x = -distance / drive.r;
  };
}

export function compactTracks(chassis, paint) {
  box(chassis, 0, 0.48, 0, 1.12, 0.30, 1.94, mats.black);
  return { profile, belts: [-1, 1].map((side) => trackUnit(chassis, side, paint)) };
}
