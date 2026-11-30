import { Crawler } from './crawler.js';
import { footprint } from './driving.js';
import {
  v,
  group,
  box,
  rounded,
  bar,
  beam,
  cyl,
  profile,
  placard,
  wording,
  batch,
  piston,
  beacon,
  rearViewMirror,
  mats,
} from './model.js';

const BLADE_WIDTH = 3.92;
const badge = wording('D6', { fg: '#ffca45', bg: '#292e29' });

// Extrude a side elevation across the machine, with positive profile X facing forward.
function sidePlate(parent, x, y, z, outline, width, material, bevel = 0.02) {
  const plate = profile(parent, outline, width, material, { bevel });
  plate.position.set(x, y, z);
  plate.rotation.y = Math.PI / 2;
  return plate;
}

function tractor(root) {
  const body = group(root);
  rounded(body, 0, 0.99, 0, 2.15, 0.45, 3.88, 0.09, mats.ochre);
  rounded(body, 0, 1.24, 1.45, 2.36, 0.65, 1.03, 0.12, mats.yellow);
  sidePlate(
    body,
    0,
    1.16,
    0.24,
    [
      [0, 0],
      [2.14, 0],
      [2.14, 0.39],
      [1.94, 0.48],
      [0.16, 0.66],
      [0, 0.6],
    ],
    1.32,
    mats.yellow,
    0.05
  );
  const hood = group(body, 0, 1.869, 0);
  hood.rotation.x = -0.101;
  rounded(hood, -0.05, 0, -0.77, 1.03, 0.021, 1.46, 0.01, mats.ochre);
  rounded(hood, -0.05, 0.014, -0.77, 1, 0.022, 1.43, 0.01, mats.yellow);
  for (let i = 0; i < 7; i++)
    box(hood, -0.07, 0.029, -1.37 + i * 0.065, 0.72, 0.014, 0.024, mats.dark);
  for (const side of [-1, 1])
    box(hood, side * 0.49 - 0.05, 0.034, -0.32, 0.056, 0.026, 0.13, mats.pin);
  box(body, 0, 1.42, -1.93, 1.15, 0.39, 0.06, mats.black);
  for (let i = 0; i < 9; i++)
    box(body, -0.5 + i * 0.125, 1.42, -1.97, 0.037, 0.34, 0.045, mats.pin);
  cyl(body, 0.52, 1.95, -0.65, 0.1, 0.11, 0.5, mats.dark);
  cyl(body, 0.52, 2.34, -0.65, 0.055, 0.065, 0.31, mats.black);
  const cap = cyl(body, 0.52, 2.5, -0.65, 0.085, 0.085, 0.021, mats.pin);
  cap.rotation.x = -0.22;

  rounded(body, 0, 1.22, 0.63, 2.26, 0.13, 2.11, 0.04, mats.dark);
  rounded(body, 0, 1.56, 0.92, 0.73, 0.22, 0.76, 0.08, mats.rubber);
  rounded(body, 0, 1.91, 1.31, 0.73, 0.7, 0.16, 0.067, mats.rubber);
  rounded(body, 0, 3.14, 0.75, 2.18, 0.15, 2.01, 0.065, mats.yellow);
  for (const side of [-1, 1]) {
    const x = side * 0.98;
    bar(body, [x, 1.24, -0.26], [x * 0.94, 3.07, -0.14], 0.088, 0.11, mats.black);
    bar(body, [x, 1.38, 1.58], [x * 0.94, 3.07, 1.58], 0.11, 0.13, mats.black);
    bar(body, [x, 1.9, 1.53], [x, 1.9, 0.06], 0.05, 0.05, mats.dark);
    bar(body, [x, 1.9, 0.06], [x, 1.27, -0.17], 0.05, 0.05, mats.dark);
    box(body, x, 1.13, -0.79, 0.75, 0.1, 2.16, mats.yellow);
    box(body, x, 3.02, -0.26, 0.28, 0.16, 0.12, mats.dark);
    box(body, x, 3.02, -0.33, 0.22, 0.11, 0.016, mats.white);
    for (let i = 0; i < 8; i++)
      box(body, side * 0.681, 1.44, -1.57 + i * 0.09, 0.018, 0.28, 0.043, mats.dark);
    placard(body, side * 0.681, 1.48, -0.28, 0.46, 0.23, badge, (side * Math.PI) / 2);
    rounded(body, side * 0.54, 1.53, 0.65, 0.22, 0.35, 0.81, 0.04, mats.black);
    beam(body, [side * 0.54, 1.71, 0.46], [side * 0.54, 1.92, 0.38], 0.027, mats.pin);
    rounded(body, side * 0.54, 1.94, 0.37, 0.081, 0.14, 0.075, 0.03, mats.rubber);
  }
  batch(body);
  const mirror = group(root, -0.85, 2.77, -0.16);
  mirror.rotation.y = 0.22;
  rounded(mirror, 0, 0, 0, 0.225, 0.275, 0.055, 0.025, mats.black);
  root.userData.mirror = rearViewMirror(mirror, 0.193, 0.24, 0.031, [0.17, -0.23, 1]);
}

function moldboard(blade) {
  const face = [
    [0.06, 0.02],
    [-0.11, 0.26],
    [-0.22, 0.54],
    [-0.24, 0.78],
    [-0.18, 1.01],
    [-0.09, 1.15],
    [-0.18, 1.18],
    [-0.31, 0.98],
    [-0.37, 0.74],
    [-0.35, 0.49],
    [-0.22, 0.21],
    [-0.04, 0],
  ];
  sidePlate(blade, 0, 0, 0, face, BLADE_WIDTH, mats.yellow);
  sidePlate(
    blade,
    0,
    0,
    0,
    [
      [0.12, 0],
      [0.025, 0.16],
      [-0.058, 0.14],
      [0.01, 0],
    ],
    BLADE_WIDTH + 0.04,
    mats.worn,
    0.01
  );
  box(blade, 0, 0.76, 0.38, BLADE_WIDTH - 0.13, 0.15, 0.17, mats.ochre);
  box(blade, 0, 1.15, 0.19, BLADE_WIDTH - 0.12, 0.065, 0.066, mats.worn);
  for (const side of [-1, 1]) {
    sidePlate(
      blade,
      side * (BLADE_WIDTH / 2 - 0.045),
      0,
      0,
      [
        [0.05, 0.06],
        [0.13, 0.42],
        [-0.07, 1.14],
        [-0.27, 0.99],
        [-0.34, 0.49],
        [-0.2, 0.16],
      ],
      0.085,
      mats.edge
    );
    for (const x of [0.79, 1.49])
      sidePlate(
        blade,
        side * x,
        0,
        0,
        [
          [-0.12, 0.12],
          [-0.59, 0.3],
          [-0.4, 0.81],
          [-0.28, 0.98],
        ],
        0.09,
        mats.ochre
      );
    const x = side * (BLADE_WIDTH / 2 - 0.08);
    cyl(blade, x, 1.32, 0.15, 0.028, 0.032, 0.4, mats.dark);
    cyl(blade, x, 1.53, 0.15, 0.032, 0.032, 0.12, mats.red);
  }
  batch(blade);
}

export class Bulldozer extends Crawler {
  constructor(scene) {
    super(scene, 2.65, 1.04);
    this.root = this.chassis;
    this.root.name = 'Bulldozer';
    tractor(this.root);
    this.cameraMount = group(this.root, 0, 2.77, 1.19);
    this.flash = beacon(this.root, 0.79, 3.22, 1.38, 0.43);
    this.liftArms = group(this.root, 0, 0.62, 0.14);
    const frame = group(this.liftArms);
    for (const side of [-1, 1])
      bar(frame, [side * 1.44, 0, 0], [side * 1.46, -0.31, -3.07], 0.17, 0.21, mats.yellow);
    box(frame, 0, -0.31, -3.07, 3.07, 0.16, 0.18, mats.ochre);
    batch(frame);
    this.blade = group(this.liftArms, 0, -0.77, -3.43);
    moldboard(this.blade);
    this.cylinders = [-1, 1].map((side) =>
      piston(
        this.root,
        group(this.root, side * 0.83, 1.58, -1.42),
        group(this.blade, side * 0.8, 0.76, 0.49),
        0.096
      )
    );
    this.reset();
  }
  reset() {
    this.resetTracks();
    this.root.rotation.set(0, 0, 0);
    this.bladeRaised = false;
    this.bladeLift = 0;
    this.poseBlade();
  }
  bodyArea() {
    return footprint(this.root, 1.53, 2.19);
  }
  bladeArea() {
    return footprint(this.blade, BLADE_WIDTH / 2 + 0.03, 0.37, 0.22);
  }
  poseBlade() {
    this.liftArms.rotation.x = this.bladeLift * 0.31;
    this.blade.rotation.x = -this.liftArms.rotation.x;
    this.cylinders.forEach((pose) => pose());
  }
  lift(dt) {
    const remaining = Number(this.bladeRaised) - this.bladeLift;
    if (!remaining) return;
    this.bladeLift += Math.sign(remaining) * Math.min(Math.abs(remaining), dt * 1.35);
    this.poseBlade();
  }
  push(terrain, distance, canWork) {
    const edge = this.blade.localToWorld(v(0, 0, -0.12));
    return terrain.pushBlade(edge, this.root.rotation.y, BLADE_WIDTH / 2, distance, canWork);
  }
}
