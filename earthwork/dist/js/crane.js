import * as T from 'three';
import {
  bar,
  batch,
  beacon,
  beam,
  box,
  clamp,
  cyl,
  group,
  material,
  mats,
  mesh,
  placard,
  rounded,
  v,
  wording,
} from './model.js';
import { cargoFootprint } from './cargo.js';
import { footprint } from './driving.js';

const MAST_HEIGHT = 17,
  MIN_HOOK_HEIGHT = -3;
export const MIN_RADIUS = 3.2,
  MAX_RADIUS = 38.5,
  MAX_HOOK_HEIGHT = MAST_HEIGHT - 1.25;
const ROPE_TOP = MAST_HEIGHT - 0.25,
  BLOCK_TOP = 0.64,
  SLING_RISE = 0.72;
const steel = material('#d2a043', 0.63, 0.38),
  wire = material('#424943', 0.64, 0.62),
  concrete = material('#aaa899', 0.91);

function mast(root) {
  const r = 0.65,
    step = MAST_HEIGHT / 12;
  box(root, 0, 0.14, 0, 2.8, 0.48, 2.8, concrete);
  for (const x of [-r, r])
    for (const z of [-r, r]) bar(root, [x, 0, z], [x, MAST_HEIGHT, z], 0.13, 0.13, steel);
  for (let i = 0; i < 12; i++) {
    const y = i * step;
    for (const s of [-r, r]) {
      bar(root, [-r, y, s], [r, y + step, s], 0.075, 0.075, steel);
      bar(root, [s, y, -r], [s, y + step, r], 0.075, 0.075, steel);
      box(root, 0, y, s, 2 * r, 0.09, 0.09, steel);
      box(root, s, y, 0, 0.09, 0.09, 2 * r, steel);
    }
  }
  cyl(root, 0, MAST_HEIGHT - 0.12, 0, 1.02, 1.02, 0.32, mats.dark, 32);
  batch(root);
}

function jib(upper) {
  const frame = group(upper),
    rear = -7.5,
    tip = 39;
  for (const z of [-0.54, 0.54]) {
    beam(frame, [rear, 0, z], [tip, 0, z], 0.09, steel);
    for (let x = rear; x < tip; x += 1.5) {
      beam(frame, [x, 0, z], [x + 0.75, 1.14, 0], 0.047, steel);
      beam(frame, [x + 0.75, 1.14, 0], [x + 1.5, 0, z], 0.047, steel);
    }
  }
  beam(frame, [rear, 1.14, 0], [tip, 1.14, 0], 0.08, steel);
  for (const z of [-0.54, 0.54]) beam(frame, [-0.85, 0, z], [0, 4.2, 0], 0.095, steel);
  for (const x of [-6.7, 14, 32]) beam(frame, [0, 4.2, 0], [x, 1.14, 0], 0.038, wire);
  for (let i = 0; i < 5; i++) box(frame, -7.2 + i * 0.51, 0.1, 0, 0.47, 1.64, 1.56, concrete);
  batch(frame);
}

function cab(upper) {
  const cabin = group(upper, 1.35, -1.48, 1.19);
  cabin.rotation.y = -Math.PI / 2; // Face along the jib's +X rail.
  const frame = group(cabin);
  box(frame, 0, 1.94, 0, 1.61, 0.1, 2.15, mats.white);
  box(frame, 0, 0.11, 0.6, 1.55, 0.13, 0.86, mats.dark);
  box(frame, 0, 0.65, 0.99, 1.49, 1.13, 0.08, mats.white);
  for (const x of [-0.76, 0.76]) {
    bar(frame, [x, 0.13, -0.77], [x, 1.94, -1.03], 0.065, 0.062, mats.white);
    box(frame, x, 1.02, 0.98, 0.07, 1.84, 0.08, mats.white);
    box(frame, x, 0.15, 0.1, 0.075, 0.1, 1.84, mats.white);
    rounded(frame, x * 0.69, 0.69, 0.06, 0.23, 0.22, 0.57, 0.04, mats.dark);
    beam(frame, [x * 0.69, 0.76, -0.11], [x * 0.65, 0.97, -0.16], 0.027, mats.pin);
    rounded(frame, x * 0.65, 0.99, -0.16, 0.079, 0.13, 0.083, 0.03, mats.rubber);
  }
  box(frame, 0, 0.15, -0.78, 1.58, 0.084, 0.075, steel);
  rounded(frame, 0, 0.58, 0.36, 0.61, 0.18, 0.59, 0.06, mats.rubber);
  rounded(frame, 0, 0.92, 0.66, 0.61, 0.69, 0.1, 0.045, mats.rubber);
  box(frame, 0.64, 0.79, -0.69, 0.31, 0.18, 0.06, mats.dark);
  placard(frame, 0.64, 0.79, -0.655, 0.27, 0.12, wording('TC 39', { fg: '#f3c658' }));
  batch(frame);
  const glass = group(cabin);
  const front = box(glass, 0, 1.04, -0.9, 1.46, 1.76, 0.018, mats.glass);
  front.rotation.x = -0.143;
  for (const x of [-0.76, 0.76]) box(glass, x, 1.04, 0.08, 0.02, 1.71, 1.7, mats.glass);
  return { glass: batch(glass), cameraMount: group(cabin, 0, 1.42, 0.12) };
}

export class TowerCrane {
  constructor(scene, terrain, cargo, surface) {
    this.scene = scene;
    this.terrain = terrain;
    this.cargo = cargo;
    this.surface = surface;
    this.root = group(scene, -11.5, 0, -25.5);
    this.root.name = 'Tower crane';
    mast(this.root);
    this.upper = group(this.root, 0, MAST_HEIGHT, 0);
    jib(this.upper);
    Object.assign(this, cab(this.upper));
    this.flash = beacon(this.upper, 0, 4.2, 0, 0.43);

    this.trolley = group(this.upper);
    box(this.trolley, 0, -0.17, 0, 0.85, 0.22, 1.26, mats.dark);
    for (const x of [-0.28, 0.28])
      for (const z of [-0.55, 0.55])
        cyl(this.trolley, x, 0, z, 0.15, 0.15, 0.16, steel).rotation.x = Math.PI / 2;
    batch(this.trolley);
    this.ropes = group(this.trolley, 0, ROPE_TOP - MAST_HEIGHT, 0);
    for (const z of [-0.12, 0.12]) cyl(this.ropes, 0, -0.5, z, 0.025, 0.025, 1, wire, 8);
    batch(this.ropes);
    this.hook = group(this.trolley);
    rounded(this.hook, 0, 0.46, 0, 0.36, 0.38, 0.36, 0.06, steel);
    box(this.hook, 0, 0.47, 0, 0.366, 0.09, 0.366, mats.black);
    const bend = mesh(
      this.hook,
      new T.TorusGeometry(0.125, 0.038, 8, 20, Math.PI * 1.63),
      mats.steel,
      0,
      0.14,
      0
    );
    bend.rotation.z = Math.PI / 2;
    batch(this.hook);
    this.slings = group(this.hook);
    for (const x of [-0.62, 0.62])
      for (const z of [-0.54, 0.54]) beam(this.slings, [0, 0.04, 0], [x, -1, z], 0.026, mats.ochre);
    batch(this.slings);
  }
  reset() {
    const load = this.cargo.find((item) => item.home.kind === 'cement');
    this.held = null;
    this.aim(load.home.x, load.home.z);
    this.hookHeight = this.terrain.height(load.home.x, load.home.z) + load.height + SLING_RISE;
    this.pose();
  }
  aim(x, z) {
    const dx = x - this.root.position.x,
      dz = z - this.root.position.z;
    this.yaw = Math.atan2(-dz, dx);
    this.radius = Math.hypot(dx, dz);
  }
  canReach(radius, height) {
    return (
      radius >= MIN_RADIUS &&
      radius <= MAX_RADIUS &&
      height >= MIN_HOOK_HEIGHT &&
      height <= MAX_HOOK_HEIGHT
    );
  }
  pose() {
    this.upper.rotation.y = this.yaw;
    this.trolley.position.x = this.radius;
    this.hook.position.y = this.hookHeight - MAST_HEIGHT;
    this.ropes.scale.y = ROPE_TOP - this.hookHeight - BLOCK_TOP;
    this.slings.visible = !!this.held;
    if (this.held) {
      this.slings.scale.y = this.held.height + SLING_RISE - 0.16;
      this.slings.quaternion.copy(this.held.root.quaternion);
    }
    // Frame the hook below center so the operator can also see the landing area and skyline.
    const sightline = this.cameraMount.parent.worldToLocal(this.hook.getWorldPosition(v()));
    sightline.sub(this.cameraMount.position);
    this.cameraMount.rotation.y = Math.atan2(-sightline.x, -sightline.z);
    const hookPitch = Math.atan2(sightline.y, Math.hypot(sightline.x, sightline.z));
    this.viewPitch = Math.min(0, hookPitch + T.MathUtils.degToRad(12));
  }
  workingArea() {
    return this.held ? cargoFootprint(this.held) : footprint(this.hook, 0.15, 0.15);
  }
  operate(dt, swing, travel, lift) {
    if (!(swing || travel || lift)) return;
    const turn = swing * Math.min(0.32, 4.8 / this.radius) * dt;
    const slide = travel * 4.2 * dt;
    // Keep a low hook from passing through a fence between two frames.
    const steps = Math.max(1, Math.ceil(Math.hypot(turn * this.radius, slide) / 0.25));
    for (let i = 0; i < steps; i++)
      this.moveHook(turn / steps, slide / steps, (lift * 3 * dt) / steps);
    this.pose();
  }
  moveHook(turn, slide, lift) {
    const offset = this.held ? this.held.height + SLING_RISE : 0.06;
    const height = clamp(this.hookHeight + lift, MIN_HOOK_HEIGHT, MAX_HOOK_HEIGHT);
    this.upper.rotation.y =
      T.MathUtils.euclideanModulo(this.yaw + turn + Math.PI, 2 * Math.PI) - Math.PI;
    this.trolley.position.x = clamp(this.radius + slide, MIN_RADIUS, MAX_RADIUS);
    let floor = this.surface(this.workingArea(), this.held).height + offset;
    if ((turn || slide) && this.hookHeight < floor - 0.045 && height < floor) {
      this.upper.rotation.y = this.yaw;
      this.trolley.position.x = this.radius;
      floor = this.surface(this.workingArea(), this.held).height + offset;
    }
    this.yaw = this.upper.rotation.y;
    this.radius = this.trolley.position.x;
    this.hookHeight = Math.max(floor, height);
  }
  action() {
    if (this.held) {
      const load = this.held;
      const { height, open } = this.surface(cargoFootprint(load), load);
      if (!open) return 'Move the pallet over clear ground inside the yard.';
      if (this.hookHeight - load.height - SLING_RISE > height + 0.16)
        return 'Lower the pallet to the ground before unhooking.';
      this.scene.attach(load.root);
      load.root.position.y = height;
      this.held = null;
      this.pose();
      return load.home.label + ' set down.';
    }
    const hook = this.hook.getWorldPosition(v());
    const load = this.cargo.find(({ root, height }) => {
      if (root.parent !== this.scene) return false;
      const { x, y, z } = root.position;
      const radius = Math.hypot(x - this.root.position.x, z - this.root.position.z);
      const gap = hook.y - (y + height);
      return (
        this.canReach(radius, y + height + SLING_RISE) &&
        Math.hypot(x - hook.x, z - hook.z) <= 0.8 &&
        gap >= -0.08 &&
        gap <= SLING_RISE + 0.45
      );
    });
    if (!load) return 'Center the hook over a pallet and lower it to attach.';
    this.aim(load.root.position.x, load.root.position.z);
    this.hookHeight = load.root.position.y + load.height + SLING_RISE;
    this.pose();
    this.hook.attach(load.root);
    this.held = load;
    this.pose();
    return load.home.label + ' hooked · Raise the hoist to lift.';
  }
}
