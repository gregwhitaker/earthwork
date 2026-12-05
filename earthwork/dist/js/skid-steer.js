import * as T from 'three';
import { Crawler } from './crawler.js';
import { footprint } from './driving.js';
import { compactTracks } from './compact-tracks.js';
import {
  v, group, mesh, box, rounded, beam, bar, tube, sidePlate, piston, batch, beacon,
  placard, wording, material, mats, clamp,
} from './model.js';

const bucketWidth = 1.88;
const hingeAxis = v(1, 0, 0);
const armTravel = 1.24;
const linkTravel = -1.18;
const dumpAngle = -0.88;
const curlAngle = 0.56;
const paint = material('#f2ae45', 0.54, 0.20);
const pressedSteel = material('#d3983e', 0.60, 0.22);
const cabSteel = material('#2a292b', 0.54, 0.33);
const bucketSteel = material('#38373a', 0.67, 0.39);
const cuttingEdge = material('#77746c', 0.51, 0.53);
const glazing = material('#759094', 0.20, 0.18, {
  transparent: true, opacity: 0.28, depthWrite: false, side: T.DoubleSide,
});
const badge = wording('CTL 75', { fg: '#f9f6e9', bg: '#222123', italics: true });
const fleet = wording('NY', { fg: '#faf5df', bg: '#242325', sub: 'NORTH YARD' });
badge.repeat.x = 0.68;
badge.offset.x = 0.16;
fleet.repeat.x = 0.35;
fleet.offset.x = 0.325;
const bucketPinY = -1.46;
// Forward distance and height from the attachment pins, in metres.
const cheek = [
  [0.105, 0.42], [0.30, 0.39], [0.76, -0.035], [1.00, -0.20],
  [1.00, -0.25], [0.20, -0.25], [0.08, -0.17], [0.05, 0.02],
];
const bucketOutline = [...cheek, [-0.13, 0.34], [-0.11, -0.10]];

function sideWindow(front, rear, bottom, top) {
  const s = new T.Shape();
  s.moveTo(front + 0.07, bottom);
  s.quadraticCurveTo(front - 0.02, bottom, front, bottom + 0.13);
  s.lineTo(front + 0.17, top - 0.28);
  s.quadraticCurveTo(front + 0.23, top, front + 0.43, top);
  s.lineTo(rear - 0.19, top);
  s.quadraticCurveTo(rear - 0.055, top, rear - 0.026, top - 0.19);
  s.lineTo(rear, bottom + 0.09);
  s.quadraticCurveTo(rear, bottom, rear - 0.09, bottom);
  s.closePath();
  return s;
}
function doorOutline(half, bottom, top) {
  const s = new T.Shape();
  s.moveTo(-half + 0.17, bottom);
  s.quadraticCurveTo(-half + 0.065, bottom, -half, bottom + 0.24);
  s.lineTo(-half, top - 0.31);
  s.quadraticCurveTo(-half, top, -half + 0.24, top);
  s.lineTo(half - 0.24, top);
  s.quadraticCurveTo(half, top, half, top - 0.31);
  s.lineTo(half, bottom + 0.24);
  s.quadraticCurveTo(half - 0.065, bottom, half - 0.17, bottom);
  s.closePath();
  return s;
}
function cab(body, glass) {
  const sideFrame = sideWindow(-0.965, 0.675, 0.865, 2.17);
  const sideOpening = sideWindow(-0.878, 0.594, 1.042, 2.071);
  sideFrame.holes.push(sideOpening);
  const surround = new T.ExtrudeGeometry(sideFrame, {
    depth: 0.049, bevelEnabled: true, bevelSize: 0.009, bevelThickness: 0.009, bevelSegments: 2,
  }).translate(0, 0, -0.0245).rotateY(-Math.PI / 2);
  const sideGlass = new T.ShapeGeometry(sideOpening).rotateY(-Math.PI / 2);
  const door = group(body, 0, 0.891, -0.973);
  const windshield = group(glass, 0, door.position.y, door.position.z);
  door.rotation.x = windshield.rotation.x = 0.194;
  const doorFrame = doorOutline(0.561, 0, 1.272);
  const doorOpening = doorOutline(0.502, 0.14, 1.204);
  doorFrame.holes.push(doorOpening);
  mesh(door, new T.ExtrudeGeometry(doorFrame, {
    depth: 0.043, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.009, bevelSegments: 2,
  }), cabSteel);
  mesh(windshield, new T.ShapeGeometry(doorOpening), glazing).castShadow = false;
  const sill = new T.Shape();
  sill.moveTo(-0.44, 0.09);
  sill.quadraticCurveTo(-0.38, 0.30, -0.16, 0.305);
  sill.quadraticCurveTo(0.18, 0.365, 0.44, 0.16);
  sill.lineTo(0.38, 0.058);
  sill.lineTo(-0.40, 0.058);
  sill.closePath();
  mesh(door, new T.ExtrudeGeometry(sill, {
    depth: 0.022, bevelEnabled: true, bevelSize: 0.009, bevelThickness: 0.006, bevelSegments: 2,
  }), cabSteel, 0, 0, -0.019);
  for (const y of [0.35, 0.68])
    rounded(door, -0.539, y, -0.018, 0.056, 0.056, 0.035, 0.012, cabSteel);
  tube(door, [[-0.54, 0.35, -0.028], [-0.59, 0.39, -0.075],
    [-0.59, 0.64, -0.075], [-0.54, 0.68, -0.028]], 0.018, mats.rubber);
  beam(door, [0.34, 0.15, -0.020], [0.105, 0.35, -0.025], 0.009, cabSteel);
  bar(door, [-0.05, 0.32, -0.028], [0.27, 0.39, -0.028], 0.012, 0.016, mats.rubber);
  rounded(body, 0, 2.157, -0.034, 1.228, 0.077, 1.45, 0.037, cabSteel);
  rounded(body, 0, 1.48, 0.627, 1.11, 1.15, 0.07, 0.034, cabSteel);
  box(body, 0, 1.72, 0.582, 0.90, 0.42, 0.014, mats.glass);
  rounded(body, 0, 0.893, -0.39, 1.10, 0.06, 1.30, 0.025, mats.rubber);
  for (const x of [-0.26, 0.26]) {
    const pedal = group(body, x, 0.944, -0.68);
    pedal.rotation.x = 0.22;
    rounded(pedal, 0, 0.034, 0, 0.18, 0.045, 0.30, 0.015, mats.dark);
    for (let i = -2; i <= 2; i++)
      box(pedal, 0, 0.061, i * 0.05, 0.15, 0.014, 0.016, mats.pin);
  }
  rounded(body, 0, 0.91, 0.11, 0.64, 0.18, 0.62, 0.07, mats.rubber);
  rounded(body, 0, 1.24, 0.44, 0.61, 0.63, 0.13, 0.065, mats.rubber);
  for (const x of [-0.275, 0.275])
    rounded(body, x, 1.23, 0.366, 0.093, 0.45, 0.16, 0.044, mats.rubber);
  rounded(body, 0, 1.62, 0.423, 0.34, 0.19, 0.10, 0.041, mats.rubber);
  for (const side of [-1, 1]) {
    const x = side * 0.587;
    mesh(body, surround, cabSteel, x);
    mesh(glass, sideGlass, glazing, x - side * 0.019).castShadow = false;
    for (let i = 0; i < 14; i++) {
      const t = i / 13;
      const bottomZ = -0.866 + 1.448 * t, topZ = -0.64 + 1.18 * t;
      bar(body, [x, 1.028, bottomZ], [x, 2.081, topZ], 0.013, 0.016, cabSteel);
    }
    for (let i = 1; i <= 9; i++) {
      const t = i / 10, y = 1.04 + 1.03 * t;
      bar(body, [x, y, -0.89 + 0.236 * t], [x, y, 0.598 - 0.025 * t],
        0.012, 0.015, cabSteel);
    }
    const lampX = side * 0.526;
    beam(body, [lampX, 2.115, -0.710], [lampX, 2.115, -0.809], 0.071, cabSteel);
    beam(body, [lampX, 2.115, -0.812], [lampX, 2.115, -0.819], 0.049, mats.white);
    rounded(body, side * 0.44, 1.04, 0.02, 0.18, 0.24, 0.59, 0.042, mats.black);
    beam(body, [side * 0.44, 1.13, -0.14], [side * 0.42, 1.30, -0.21], 0.021, mats.pin);
    rounded(body, side * 0.42, 1.32, -0.22, 0.065, 0.11, 0.072, 0.026, mats.rubber);
  }
}
function loaderBody(root) {
  const body = group(root), glass = group(root);
  rounded(body, 0, 0.66, -0.02, 0.97, 0.44, 2.35, 0.055, paint);
  rounded(body, 0, 0.80, -0.09, 1.22, 0.15, 2.02, 0.04, paint);
  sidePlate(body, 0, 0, 0, [
    [-1.40, 0.66], [-1.19, 0.71], [-1.15, 1.01], [-0.57, 1.16],
    [-0.52, 1.44], [-0.74, 1.52], [-1.30, 1.48], [-1.40, 1.35],
  ], 1.43, paint, 0.032);
  rounded(body, 0, 1.488, 1.005, 1.19, 0.064, 0.67, 0.03, cabSteel);
  box(body, 0, 1.11, 1.423, 1.10, 0.37, 0.044, cabSteel);
  for (let i = 0; i < 6; i++)
    box(body, 0, 0.971 + i * 0.056, 1.449, 1.04, 0.018, 0.026, mats.dark);
  for (const side of [-1, 1]) {
    sidePlate(body, side * 0.626, 0, 0, [
      [1.27, 0.61], [1.28, 0.81], [0.74, 0.92], [-0.69, 1.285],
      [-1.21, 1.26], [-1.26, 1.055], [-0.73, 1.034], [0.54, 0.703],
    ], 0.158, paint, 0.024);
    sidePlate(body, side * 0.70, 0, 0, [
      [-1.35, 0.73], [-1.16, 0.75], [-1.09, 1.15], [-0.78, 1.38],
      [-0.81, 1.66], [-1.08, 1.77], [-1.14, 1.93], [-1.30, 1.97], [-1.35, 1.88],
    ], 0.153, paint);
    sidePlate(body, side * 0.64, 0, 0, [
      [0.71, 0.94], [0.57, 1.24], [-0.46, 1.52], [-0.75, 1.43], [-0.68, 1.22],
    ], 0.082, cabSteel);
    for (let i = 0; i < 7; i++) {
      const z = -0.41 + i * 0.092, y = 1.14 + z * 0.27;
      bar(body, [side * 0.691, y, z], [side * 0.691, y + 0.12, z + 0.027],
        0.022, 0.028, mats.dark);
    }
    placard(body, side * 0.803, 1.34, 1.153, 0.285, 0.18, fleet, side * Math.PI / 2);
    box(body, side * 0.62, 1.31, 1.432, 0.13, 0.08, 0.024, mats.red);
    beam(body, [side * 0.60, 1.88, 1.21], [side * 0.805, 1.88, 1.21], 0.07, mats.pin);
  }
  beam(body, [-0.71, 1.89, 1.22], [0.71, 1.89, 1.22], 0.048, cabSteel);
  cab(body, glass);
  batch(body);
  return batch(glass);
}

function liftFrame(arms) {
  const frame = group(arms);
  const outline = [
    [-0.115, -0.07], [-0.088, 0.121], [0.105, 0.145], [1.64, -0.300],
    [1.91, -0.416], [2.11, -0.68], [2.23, -0.91], [2.58, -1.215],
    [2.623, bucketPinY - 0.038], [2.468, bucketPinY - 0.085], [2.376, -1.245],
    [2.05, -1.032], [1.85, -0.736], [1.64, -0.579], [0.17, -0.138],
  ];
  for (const side of [-1, 1]) {
    const x = side * 0.76;
    sidePlate(frame, x, 0, 0, outline, 0.151, paint);
    sidePlate(frame, x + side * 0.082, 0, 0, [
      [-0.056, 0.071], [0.21, 0.086], [0.41, -0.032], [0.30, -0.179], [-0.076, -0.116],
    ], 0.026, paint, 0.012);
    for (const [y, z] of [[0, 0], [-0.53, -1.79], [bucketPinY, -2.54]]) {
      beam(frame, [x - 0.093, y, z], [x + 0.093, y, z], 0.064, mats.pin);
      beam(frame, [side * 0.843, y, z], [side * 0.87, y, z], 0.080, pressedSteel);
      beam(frame, [side * 0.87, y, z], [side * 0.879, y, z], 0.050, paint);
      beam(frame, [side * 0.879, y, z], [side * 0.887, y, z], 0.022, mats.steel, 0.022, 6);
    }
    sidePlate(frame, side * 0.836, 0, 0, [
      [1.02, -0.268], [1.08, -0.26], [1.48, -0.379],
      [1.50, -0.412], [1.45, -0.431], [1.04, -0.31],
    ], 0.008, pressedSteel, 0.007);
    const label = placard(frame, side * 0.86, -0.195, -0.76, 0.384, 0.106, badge, side * Math.PI / 2);
    label.rotateZ(-side * 0.27);
    tube(frame, [[x - side * 0.088, -0.49, -1.67], [x - side * 0.098, -0.55, -1.86],
      [x - side * 0.099, -0.85, -2.13], [x - side * 0.12, -0.92, -2.21]], 0.018, mats.rubber);
  }
  box(frame, 0, -0.952, -2.17, 1.53, 0.155, 0.186, paint);
  for (let i = 0; i < 3; i++)
    box(frame, 0, -0.869, -2.24 + i * 0.057, 0.62, 0.015, 0.025, mats.rubber);
  box(frame, 0, -1.31, -2.447, 1.49, 0.13, 0.16, cabSteel);
  batch(frame);
}

function loaderBucket(bucket) {
  const shell = group(bucket);
  sidePlate(shell, 0, 0, 0, [
    ...cheek.slice(4), cheek[0], [0.17, 0.40], [0.115, 0.025],
    [0.14, -0.12], [0.23, -0.19], [1.00, -0.21],
  ], bucketWidth, bucketSteel, 0.012);
  for (const side of [-1, 1]) {
    sidePlate(shell, side * (bucketWidth / 2 - 0.022), 0, 0, cheek, 0.047, bucketSteel, 0.012);
    sidePlate(shell, side * 0.76, 0, 0,
      [[-0.11, 0.12], [0.09, 0.29], [0.08, -0.17], [-0.09, -0.09]], 0.11, mats.dark);
  }
  box(shell, 0, 0.409, -0.13, bucketWidth + 0.02, 0.057, 0.081, cabSteel);
  sidePlate(shell, 0, 0, 0,
    [[0.115, 0.14], [0.164, 0.116], [0.171, 0.071], [0.105, 0.051]], bucketWidth - 0.12, bucketSteel, 0.012);
  box(shell, 0, 0.25, 0.033, 1.43, 0.17, 0.17, mats.dark);
  box(shell, 0, -0.229, -0.94, bucketWidth + 0.04, 0.051, 0.15, cuttingEdge);
  for (let i = -3; i <= 3; i++)
    box(shell, i * 0.26, -0.197, -0.91, 0.036, 0.014, 0.036, mats.pin);
  batch(shell);
  const soil = mesh(bucket, new T.SphereGeometry(1, 18, 7, 0, Math.PI * 2, 0, Math.PI / 2),
    mats.soil, 0, -0.18, -0.54);
  return soil;
}

export class SkidSteer extends Crawler {
  constructor(scene) {
    super(scene, 3.6, 1.13, (chassis) => compactTracks(chassis, paint));
    this.root = this.chassis;
    this.root.name = 'Tracked skid steer';
    this.bucketWidth = bucketWidth;
    this.bucketCapacity = 0.4;
    this.glass = loaderBody(this.root);
    this.cameraMount = group(this.root, 0, 1.84, -0.08);
    const beaconMount = group(this.root, -0.49, 1.53, 0.99);
    beaconMount.scale.setScalar(0.70);
    this.flash = beacon(beaconMount, 0, 0, 0, 0.81);
    // The rear links swing forward as the arms rise, keeping the bucket within reach of a bed.
    this.link = group(this.root, 0, 1.38, 0.49);
    const links = group(this.link);
    for (const side of [-1, 1]) {
      const x = side * 0.73;
      bar(links, [x, 0, 0], [x, 0.35, 0.45], 0.16, 0.19, paint);
      beam(links, [x - 0.11, 0, 0], [x + 0.11, 0, 0], 0.069, mats.pin);
    }
    batch(links);
    this.arms = group(this.link, 0, 0.35, 0.45);
    liftFrame(this.arms);
    this.bucket = group(this.arms, 0, bucketPinY, -2.54);
    this.soil = loaderBucket(this.bucket);
    this.lip = group(this.bucket, 0, -0.25, -1.0);
    this.cylinders = [];
    for (const side of [-1, 1]) {
      const x = side * 0.73;
      this.cylinders.push(
        piston(this.root, group(this.root, x, 1.065, 0.665), group(this.arms, x, -0.307, -0.87), 0.058),
        piston(this.arms, group(this.arms, x * 0.68, -1.02, -2.16),
          group(this.bucket, x * 0.68, 0.31, 0.12), 0.049)
      );
    }
    this.bucketBounds = new T.Box3();
    this.reset();
  }
  reset() {
    this.resetTracks();
    this.root.position.set(6.7, 0, -6.6);
    this.root.rotation.set(0, 0, 0);
    this.lift = this.tilt = this.targetTilt = this.load = 0;
    this.dumping = false;
    this.poseBucket();
  }
  get workingYaw() {
    return this.root.rotation.y;
  }
  get bucketRoom() {
    const room = this.bucketCapacity - this.load;
    return room > 1e-6 ? room : 0;
  }
  setLoad(volume) {
    this.load = clamp(volume, 0, this.bucketCapacity);
    this.soil.visible = this.load > 0;
    this.soil.scale.set(0.88, 0.40 * this.load / this.bucketCapacity, 0.38);
  }
  get fullyTipped() {
    return this.tilt === dumpAngle;
  }
  get assistedTilt() {
    return this.dumping ? dumpAngle : this.load > 0 ? 0.40 : 0;
  }
  linkageLift(tilt) {
    // At ground level the bucket rolls on its cutting edge and lifts the attachment pins.
    const lip = this.lip.position;
    const drop = lip.y * (1 - Math.cos(tilt)) + lip.z * Math.sin(tilt);
    const pinRise = -this.arms.position.z * linkTravel - this.bucket.position.z * armTravel;
    return Math.max(this.lift, drop / pinRise);
  }
  bodyArea() {
    return footprint(this.root, 0.92, 1.44);
  }
  bucketArea() {
    const { min, max } = this.bucketBounds;
    return footprint(this.root, bucketWidth / 2 + 0.025, (max.z - min.z) / 2, (max.z + min.z) / 2);
  }
  point() {
    return this.lip.getWorldPosition(v());
  }
  dischargePoint() {
    const lift = this.linkageLift(dumpAngle);
    const lip = this.lip.position.clone().applyAxisAngle(hingeAxis, dumpAngle);
    lip.add(this.bucket.position.clone().applyAxisAngle(hingeAxis, lift * armTravel));
    lip.add(this.arms.position.clone().applyAxisAngle(hingeAxis, lift * linkTravel));
    return this.root.localToWorld(lip.add(this.link.position));
  }
  poseBucket() {
    const lift = this.linkageLift(this.tilt);
    const armAngle = lift * armTravel;
    this.link.rotation.x = lift * linkTravel;
    this.arms.rotation.x = armAngle - this.link.rotation.x;
    this.bucket.rotation.x = this.tilt - armAngle;
    this.setLoad(this.load);
    this.bucket.updateWorldMatrix(true, false);
    const local = new T.Matrix4().multiplyMatrices(this.link.matrix, this.arms.matrix);
    local.multiply(this.bucket.matrix);
    const point = v();
    this.bucketBounds.makeEmpty();
    for (const [forward, height] of bucketOutline)
      this.bucketBounds.expandByPoint(point.set(0, height, -forward).applyMatrix4(local));
    this.cylinders.forEach((pose) => pose());
  }
  operate(dt, raise, curl, allowed) {
    const oldLift = this.lift, oldTilt = this.tilt;
    const travel = dt * 1.55;
    if (curl) {
      this.dumping = false;
      this.targetTilt = clamp(this.tilt + curl * travel, dumpAngle, curlAngle);
    }
    this.lift = clamp(this.lift + raise * dt * 0.48, 0, 1);
    const remaining = this.targetTilt - this.tilt;
    this.tilt = Math.abs(remaining) <= travel ? this.targetTilt : this.tilt + Math.sign(remaining) * travel;
    if (oldLift === this.lift && oldTilt === this.tilt) return true;
    this.poseBucket();
    if (allowed()) return true;
    this.lift = oldLift;
    this.tilt = this.targetTilt = oldTilt;
    this.poseBucket();
    return false;
  }
}
