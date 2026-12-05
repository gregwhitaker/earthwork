import * as T from 'three';
import { moveChassis } from './driving.js';
import {
  TRACK_GAUGE,
  TRACK_WIDTH,
  TRACK_RUN,
  TRACK_RADIUS,
  SHOE_COUNT,
  SHOE_PITCH,
  STEEL_TRACK,
} from './tread-marks.js';
import { group, box, cyl, batch, mats } from './model.js';

function trackBelt(chassis, x) {
  const belt = group(chassis, x, 0, 0);
  const count = SHOE_COUNT,
    run = TRACK_RUN,
    radius = TRACK_RADIUS,
    arc = Math.PI * radius;
  const pitch = SHOE_PITCH;
  const shoes = new T.InstancedMesh(new T.BoxGeometry(TRACK_WIDTH, 0.12, 0.158), mats.steel, count);
  const cleats = new T.InstancedMesh(
    new T.BoxGeometry(TRACK_WIDTH, 0.037, 0.044),
    mats.worn,
    count
  );
  for (const parts of [shoes, cleats]) {
    parts.instanceMatrix.setUsage(T.DynamicDrawUsage);
    parts.castShadow = parts.receiveShadow = true;
    belt.add(parts);
  }
  const pad = new T.Object3D();
  return (distance) => {
    const phase = T.MathUtils.euclideanModulo(distance, pitch);
    for (let i = 0; i < count; i++) {
      const s = i * pitch + phase;
      let angle = 0,
        z;
      if (s < run) z = run / 2 - s;
      else if (s < run + arc) {
        angle = -(s - run) / radius;
        z = -run / 2 + radius * Math.sin(angle);
      } else if (s < 2 * run + arc) {
        angle = -Math.PI;
        z = -run / 2 + s - run - arc;
      } else {
        angle = -Math.PI - (s - 2 * run - arc) / radius;
        z = run / 2 + radius * Math.sin(angle);
      }
      pad.rotation.x = angle;
      pad.position.set(0, 0.5 + radius * Math.cos(angle), z);
      pad.updateMatrix();
      shoes.setMatrixAt(i, pad.matrix);
      pad.translateY(0.071);
      pad.updateMatrix();
      cleats.setMatrixAt(i, pad.matrix);
    }
    shoes.instanceMatrix.needsUpdate = cleats.instanceMatrix.needsUpdate = true;
  };
}
function undercarriage(chassis) {
  const base = group(chassis);
  for (const side of [-1, 1]) {
    const track = group(base, (side * TRACK_GAUGE) / 2, 0, 0);
    box(track, 0, 0.5, 0, 0.6, 0.7, 3.64, mats.rubber);
    for (const z of [-1.71, -1.0, -0.29, 0.42, 1.13, 1.75]) {
      const wheel = cyl(track, 0, 0.52, z, 0.34, 0.34, 0.65, mats.dark);
      wheel.rotation.z = Math.PI / 2;
      const hub = cyl(track, 0.34 * side, 0.53, z, 0.17, 0.17, 0.05, mats.pin);
      hub.rotation.z = Math.PI / 2;
    }
  }
  box(base, 0, 0.67, 0, 1.98, 0.39, 2.51, mats.dark);
  batch(base);
  return {
    profile: STEEL_TRACK,
    belts: [-1, 1].map((side) => trackBelt(chassis, side * TRACK_GAUGE / 2)),
  };
}

export class Crawler {
  constructor(scene, travelSpeed, pivotSpeed, buildTracks = undercarriage) {
    this.chassis = group(scene);
    this.travelSpeed = travelSpeed;
    this.pivotSpeed = pivotSpeed;
    const tracks = buildTracks(this.chassis);
    this.trackProfile = tracks.profile;
    this.belts = tracks.belts;
  }
  resetTracks() {
    this.stopTracks();
    this.trackDistances = [0, 0];
    this.lastTrackDistances = [NaN, NaN];
    this.belts.forEach((setDistance) => setDistance(0));
  }
  get speed() {
    return (this.leftSpeed + this.rightSpeed) / 2;
  }
  stopTracks() {
    this.leftSpeed = this.rightSpeed = 0;
  }
  drive(dt, throttle, turn, terrain, allowed) {
    const travel = throttle * this.travelSpeed,
      differential = turn * this.pivotSpeed;
    const scale = Math.max(1, (Math.abs(travel) + Math.abs(differential)) / this.travelSpeed);
    const accelerate = (speed, target) => {
      const next = T.MathUtils.damp(speed, target / scale, target ? 3.2 : 7.5, dt);
      return Math.abs(next) < 0.012 ? 0 : next;
    };
    this.leftSpeed = accelerate(this.leftSpeed, travel - differential);
    this.rightSpeed = accelerate(this.rightSpeed, travel + differential);
    const rotation = ((this.rightSpeed - this.leftSpeed) * dt) / this.trackProfile.gauge;
    const distance = this.speed * dt;
    if (!moveChassis(this.chassis, dt, distance, rotation, terrain, () => allowed(this))) {
      this.stopTracks();
      return 0;
    }
    if (!dt || (!this.leftSpeed && !this.rightSpeed)) return 0;
    this.trackDistances[0] += this.leftSpeed * dt;
    this.trackDistances[1] += this.rightSpeed * dt;
    this.belts.forEach((setDistance, i) => setDistance(this.trackDistances[i]));
    terrain.treadMarks.record(this.chassis, this.trackDistances, this.lastTrackDistances, this.trackProfile);
    return distance;
  }
}
