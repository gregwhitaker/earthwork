const version = 4;
const progressNumbers = ['loaded', 'hauled', 'dischargeClock'];
const siteNumbers = ['time', ...progressNumbers];
const armAxes = ['yaw', 'reach', 'tipY', 'curl'];
const excavatorNumbers = [...armAxes, 'load', 'leftSpeed', 'rightSpeed'];
const bulldozerNumbers = ['leftSpeed', 'rightSpeed', 'bladeLift'];
const skidSteerNumbers = ['leftSpeed', 'rightSpeed', 'lift', 'tilt', 'load'];
const driveNumbers = ['speed', 'steer'];
const craneAxes = ['yaw', 'radius', 'hookHeight'];

export class SiteSaveError extends Error {}

function pick(source, keys) {
  return Object.fromEntries(keys.map((key) => [key, source[key]]));
}

function chassis(root) {
  return { position: root.position.toArray(), heading: root.rotation.y };
}

function wheeledVehicle(machine) {
  return {
    ...chassis(machine.root),
    ...pick(machine, driveNumbers),
    wheels: machine.wheels.map(({ rotation }) => [rotation.x, rotation.y]),
    steeringAngle: machine.steering.rotation.z,
  };
}

function trackedVehicle(machine, fields) {
  return {
    ...chassis(machine.chassis),
    ...pick(machine, fields),
    trackDistances: [...machine.trackDistances],
    lastTrackDistances: [...machine.lastTrackDistances],
  };
}

function captureProgress(game) {
  const { excavator, truck, forklift, crane, bulldozer, skidSteer } = game;
  return {
    ...pick(game, progressNumbers),
    vehicle: game.vehicle,
    view: [game.lookYaw, game.lookPitch],
    travelMode: game.travelMode,
    aimedTruck: game.aimedTruck,
    digSpot: game.digSpot.toArray(),
    motion: structuredClone(game.anim),
    excavator: {
      ...chassis(excavator.chassis),
      ...pick(excavator, excavatorNumbers),
      trackDistances: [...excavator.trackDistances],
    },
    truck: { ...wheeledVehicle(truck), fill: truck.fill, tip: truck.tip, tipping: truck.tipping },
    forklift: {
      ...wheeledVehicle(forklift),
      height: forklift.height,
      spacing: forklift.spacing,
      target: forklift.target,
      held: game.cargo.indexOf(forklift.held),
    },
    crane: { ...pick(crane, craneAxes), held: game.cargo.indexOf(crane.held) },
    bulldozer: trackedVehicle(bulldozer, [...bulldozerNumbers, 'bladeRaised']),
    skidSteer: trackedVehicle(skidSteer, [...skidSteerNumbers, 'dumping', 'targetTilt']),
    // A carried pallet's pose is local to its fork carriage or crane hook.
    cargo: game.cargo.map(({ root }) => ({
      position: root.position.toArray(),
      quaternion: root.quaternion.toArray(),
    })),
  };
}

export function siteChangeKey(game) {
  // The beacons keep the clock ticking in an idle yard. Only player progress needs a new save.
  const { terrain } = game;
  return JSON.stringify([
    terrain.positions.version,
    terrain.treadMarks.revision,
    captureProgress(game),
  ]);
}

export function captureSite(game) {
  const { terrain } = game;
  const marks = terrain.treadMarks;
  return {
    version,
    savedAt: Date.now(),
    time: game.time,
    ...captureProgress(game),
    terrain: {
      heights: terrain.base.map((_, i) => terrain.positions.getY(i)),
      looseness: terrain.disturbed.slice(),
      treads: marks.depth.slice(),
      lastTrackDistances: [...game.excavator.lastTrackDistances],
    },
  };
}

const finite = Number.isFinite;
const numericFields = (value, keys) => keys.every((key) => finite(value?.[key]));
const list = (value, length, valid = finite) =>
  Array.isArray(value) && value.length === length && Array.from(value).every(valid);
const validChassis = (state) => list(state?.position, 3) && finite(state.heading);
const validTrackedVehicle = (state, fields) =>
  validChassis(state) && numericFields(state, fields) && list(state.trackDistances, 2) &&
  list(state.lastTrackDistances, 2, (n) => finite(n) || Number.isNaN(n));
const validWheeledVehicle = (state, machine) =>
  validChassis(state) &&
  numericFields(state, driveNumbers) &&
  finite(state.steeringAngle) &&
  list(state.wheels, machine.wheels.length, (wheel) => list(wheel, 2));

function validStep(step, active = false) {
  if (!finite(step?.time) || step.time <= 0) return false;
  const axes = Object.keys(step.to ?? {});
  const validEffect =
    step.effect === 'dig'
      ? list(step.point, 3) && finite(step.ground)
      : [undefined, 'reportScoop', 'transfer'].includes(step.effect);
  return (
    axes.length > 0 &&
    axes.every((axis) => armAxes.includes(axis)) &&
    numericFields(step.to, axes) &&
    (!active || numericFields(step.from, axes)) &&
    validEffect
  );
}

function validMotion(motion) {
  if (motion === null) return true;
  return (
    ['aim', 'scoop', 'dump'].includes(motion?.name) &&
    validStep(motion.active, true) &&
    finite(motion.t) &&
    motion.t >= 0 &&
    Array.isArray(motion.steps) &&
    Array.from(motion.steps).every((step) => validStep(step))
  );
}

function check(condition) {
  if (!condition) throw new SiteSaveError('The saved site data is incomplete or damaged.');
}

function validateSite(game, state) {
  if (![1, 2, 3, version].includes(state?.version)) throw new SiteSaveError('This save uses an unknown format.');
  const { excavator, truck, forklift, crane, bulldozer, skidSteer, terrain } = state;
  check(Number.isSafeInteger(state.savedAt) && state.savedAt > 0);
  check(numericFields(state, siteNumbers) && list(state.view, 2) && list(state.digSpot, 3));
  check(typeof state.vehicle === 'string' && Object.hasOwn(game.machines, state.vehicle));
  check(typeof state.travelMode === 'boolean' && typeof state.aimedTruck === 'boolean');
  check(validMotion(state.motion));

  check(validChassis(excavator) && numericFields(excavator, excavatorNumbers));
  check(list(excavator.trackDistances, 2));
  if (state.version < 3) check(state.vehicle !== 'bulldozer');
  else {
    check(validTrackedVehicle(bulldozer, bulldozerNumbers));
    check(typeof bulldozer.bladeRaised === 'boolean' && bulldozer.bladeLift >= 0 && bulldozer.bladeLift <= 1);
  }
  if (state.version < 4) check(state.vehicle !== 'skidSteer');
  else {
    check(validTrackedVehicle(skidSteer, skidSteerNumbers));
    check(skidSteer.lift >= 0 && skidSteer.lift <= 1 && Math.abs(skidSteer.tilt) <= Math.PI / 2);
    if (Object.hasOwn(skidSteer, 'targetTilt'))
      check(finite(skidSteer.targetTilt) && Math.abs(skidSteer.targetTilt) <= Math.PI / 2);
    check(skidSteer.load >= 0 && skidSteer.load <= game.skidSteer.bucketCapacity);
    check(typeof skidSteer.dumping === 'boolean' && (!skidSteer.dumping || skidSteer.load > 0));
  }
  check(validWheeledVehicle(truck, game.truck) && numericFields(truck, ['tip', 'fill']));
  check(typeof truck.tipping === 'boolean');
  check(
    validWheeledVehicle(forklift, game.forklift) && numericFields(forklift, ['height', 'spacing'])
  );
  check(forklift.target === null || finite(forklift.target));
  const validHeld = (i) => Number.isInteger(i) && i >= -1 && i < game.cargo.length;
  check(validHeld(forklift.held));
  if (state.version === 1) check(state.vehicle !== 'crane');
  else {
    check(numericFields(crane, craneAxes) && validHeld(crane.held));
    check(game.crane.canReach(crane.radius, crane.hookHeight));
    check(crane.held === -1 || crane.held !== forklift.held);
  }
  check(
    list(
      state.cargo,
      game.cargo.length,
      (load) => list(load?.position, 3) && list(load.quaternion, 4)
    )
  );

  const count = game.terrain.positions.count;
  const validSurface = (array) =>
    array instanceof Float32Array && array.length === count && array.every(finite);
  check(validSurface(terrain?.heights) && validSurface(terrain.looseness));
  check(
    terrain.treads instanceof Uint8Array &&
      terrain.treads.length === game.terrain.treadMarks.depth.length
  );
  check(list(terrain.lastTrackDistances, 2, (n) => finite(n) || Number.isNaN(n)));
}

function restoreChassis(root, state) {
  root.position.fromArray(state.position);
  root.rotation.set(0, state.heading, 0);
}

function restoreWheeledVehicle(machine, state) {
  restoreChassis(machine.root, state);
  Object.assign(machine, pick(state, driveNumbers));
  machine.steering.rotation.z = state.steeringAngle;
  machine.wheels.forEach((wheel, i) => wheel.rotation.set(...state.wheels[i], 0));
}

function restoreTracks(machine, state, fields) {
  restoreChassis(machine.chassis, state);
  Object.assign(machine, pick(state, fields));
  machine.trackDistances = [...state.trackDistances];
  machine.lastTrackDistances = [...state.lastTrackDistances];
  machine.belts.forEach((setDistance, i) => setDistance(machine.trackDistances[i]));
}

export function restoreSite(game, state) {
  // Reject an incompatible save before changing anything in the current yard.
  validateSite(game, state);
  const { excavator, truck, forklift, crane, bulldozer, skidSteer, terrain } = game;
  const ground = state.terrain;
  terrain.setSurface(ground.heights, ground.looseness);
  terrain.treadMarks.depth.set(ground.treads);
  excavator.lastTrackDistances = [...ground.lastTrackDistances];
  terrain.treadMarks.refresh();
  game.groundVersion = terrain.positions.version;

  restoreChassis(excavator.chassis, state.excavator);
  Object.assign(excavator, pick(state.excavator, excavatorNumbers));
  excavator.trackDistances = [...state.excavator.trackDistances];
  excavator.belts.forEach((setDistance, i) => setDistance(excavator.trackDistances[i]));
  excavator.update();

  restoreWheeledVehicle(truck, state.truck);
  truck.tip = state.truck.tip;
  truck.tipping = state.truck.tipping;
  truck.updateBed();
  truck.setLoad(state.truck.fill);

  restoreWheeledVehicle(forklift, state.forklift);
  Object.assign(forklift, pick(state.forklift, ['height', 'spacing', 'target']));
  forklift.held = game.cargo[state.forklift.held] ?? null;
  if (state.version === 1) crane.reset();
  else {
    Object.assign(crane, pick(state.crane, craneAxes));
    crane.held = game.cargo[state.crane.held] ?? null;
  }
  game.cargo.forEach((load, i) => {
    const parent = load === forklift.held ? forklift.carriage : load === crane.held ? crane.hook : game.scene;
    parent.add(load.root);
    load.root.position.fromArray(state.cargo[i].position);
    load.root.quaternion.fromArray(state.cargo[i].quaternion);
  });
  forklift.pose();
  crane.pose();
  if (state.version < 4) skidSteer.reset();
  if (state.version < 3) {
    bulldozer.reset();
    game.parkCrawler(bulldozer);
  } else {
    restoreTracks(bulldozer, state.bulldozer, [...bulldozerNumbers, 'bladeRaised']);
    bulldozer.poseBlade();
  }
  game.pushDustDistance = 0;
  if (state.version < 4) game.parkCrawler(skidSteer);
  else {
    restoreTracks(skidSteer, state.skidSteer, [...skidSteerNumbers, 'dumping']);
    // Earlier checkpoints only used the automatic carry and dump positions.
    skidSteer.targetTilt = skidSteer.dumping
      ? skidSteer.assistedTilt
      : state.skidSteer.targetTilt ?? skidSteer.assistedTilt;
    skidSteer.poseBucket();
  }

  game.clearInput();
  game.dirt.clear();
  Object.assign(game, pick(state, [...siteNumbers, 'vehicle', 'travelMode', 'aimedTruck']));
  game.digSpot.fromArray(state.digSpot);
  game.anim = structuredClone(state.motion);
  game.mountCamera();
  game.setView(...state.view);
  game.updateMarkers();
  for (const machine of Object.values(game.machines)) machine.flash(game.time, game.reduced);
  game.renderer.shadowMap.needsUpdate = true;
}

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('earthwork', 1);
    let blocked = false;
    request.onupgradeneeded = () => request.result.createObjectStore('sites');
    request.onblocked = () => {
      blocked = true;
      reject(new SiteSaveError('Close other Earthwork tabs and try again.'));
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      if (blocked) request.result.close();
      else resolve(request.result);
    };
  });
}

async function transact(mode, operation) {
  const db = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction('sites', mode);
      const request = operation(transaction.objectStore('sites'));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}

const slots = { manual: 'north-yard', autosave: 'north-yard-autosave' };
export const readSiteSave = (slot = 'manual') =>
  transact('readonly', (sites) => sites.get(slots[slot]));
export const writeSiteSave = (state, slot = 'manual') =>
  transact('readwrite', (sites) => sites.put(state, slots[slot]));
