import { Simulation } from './simulation.js';
import { EngineSound } from './audio.js';
import { BUCKET_CAPACITY } from './excavator.js';
import { TRUCK_CAPACITY } from './truck.js';
import { MAX_FORK_HEIGHT } from './forklift.js';
import { MAX_HOOK_HEIGHT } from './crane.js';
import {
  captureSite, restoreSite, readSiteSave, writeSiteSave, siteChangeKey, SiteSaveError,
} from './site-save.js';

const $ = (id) => document.getElementById(id),
  canvas = $('scene'),
  dialog = $('dialog'),
  sound = new EngineSound();
const svg = (id) => `<svg class="icon" aria-hidden="true"><use href="#i-${id}"/></svg>`;
const setIcon = (id, name) =>
  $(id)
    .querySelector('use')
    .setAttribute('href', '#i-' + name);
let toastTimer = 0,
  lastLayout = '',
  lastHeading = '',
  hudSignature = '',
  lastTime,
  wasReady = false;
let savedAt = null,
  autosavedAt = null,
  saveBusy = false,
  saveError = '';
const autosavePreference = 'earthwork.autosave';
const autosaveIntervalMs = 60_000;
let autosaveEnabled = readAutosavePreference(),
  autosaveElapsed = 0,
  lastAutosaveKey = null,
  autosaveWrite = null,
  autosaveError = '';
function notice(message) {
  $('toast').textContent = message;
  $('toast').classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('show'), 2750);
}
export let game;
const touchInput = matchMedia('(pointer: coarse)').matches;
const controls = {
  excavator: [
    [
      'Swing',
      [
        ['A', 'KeyA', 'Swing left'],
        ['D', 'KeyD', 'Swing right'],
      ],
    ],
    [
      'Boom',
      [
        ['W', 'KeyW', 'Raise boom'],
        ['S', 'KeyS', 'Lower boom'],
      ],
    ],
    [
      'Reach',
      [
        ['↑', 'ArrowUp', 'Extend stick'],
        ['↓', 'ArrowDown', 'Retract stick'],
      ],
    ],
    [
      'Bucket',
      [
        ['Q', 'KeyQ', 'Curl bucket'],
        ['E', 'KeyE', 'Open bucket'],
      ],
    ],
  ],
  truck: [
    [
      'Drive / reverse',
      [
        ['W', 'KeyW', 'Drive forward'],
        ['S', 'KeyS', 'Reverse'],
      ],
    ],
    [
      'Steer',
      [
        ['A', 'KeyA', 'Steer left'],
        ['D', 'KeyD', 'Steer right'],
      ],
    ],
    ['Center view', [['C', 'KeyC', 'Center view']]],
    ['Switch cab', [['V', 'KeyV', 'Switch vehicle']]],
  ],
};
controls.forklift = [
  controls.truck[0],
  controls.truck[1],
  [
    'Fork height',
    [
      ['↑', 'ArrowUp', 'Raise forks'],
      ['↓', 'ArrowDown', 'Lower forks'],
    ],
  ],
  [
    'Fork spacing',
    [
      ['Q', 'KeyQ', 'Move forks closer'],
      ['E', 'KeyE', 'Spread forks apart'],
    ],
  ],
];
controls.crane = [
  ['Slew jib', [['A', 'KeyA', 'Slew left'], ['D', 'KeyD', 'Slew right']]],
  ['Trolley', [['W', 'KeyW', 'Move trolley out'], ['S', 'KeyS', 'Move trolley in']]],
  ['Hoist', [['↑', 'ArrowUp', 'Raise hook'], ['↓', 'ArrowDown', 'Lower hook']]],
  controls.truck[2],
];
const trackControls = [
  controls.truck[0],
  [
    'Turn tracks',
    [
      ['A', 'KeyA', 'Pivot tracks left'],
      ['D', 'KeyD', 'Pivot tracks right'],
    ],
  ],
  [
    'Swing cab',
    [
      ['Q', 'KeyQ', 'Swing cab left'],
      ['E', 'KeyE', 'Swing cab right'],
    ],
  ],
  ['Face tracks', [['C', 'KeyC', 'Face the tracks']]],
];
controls.bulldozer = [trackControls[0], trackControls[1], controls.truck[2], controls.truck[3]];
controls.skidSteer = [
  trackControls[0], trackControls[1],
  ['Lift arms', [['↑', 'ArrowUp', 'Raise lift arms'], ['↓', 'ArrowDown', 'Lower lift arms']]],
  ['Curl / tip bucket', [['←', 'ArrowLeft', 'Curl bucket back'], ['→', 'ArrowRight', 'Tip bucket forward']]],
  controls.truck[2],
];
const vehicleOrder = Object.keys(controls);
function controlDeck(vehicle, drivingTracks) {
  const list = $('control-groups');
  clearHeld();
  list.replaceChildren();
  for (const [name, keys] of drivingTracks ? trackControls : controls[vehicle]) {
    const g = document.createElement('div');
    g.className = 'control-group';
    const pair = document.createElement('div');
    pair.className = 'key-pair';
    for (const [text, code, label] of keys) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'keycap';
      b.dataset.key = code;
      b.textContent = text;
      b.title = label;
      b.setAttribute('aria-label', label);
      pair.append(b);
    }
    const l = document.createElement('span');
    l.className = 'control-label';
    l.textContent = name;
    g.append(pair, l);
    list.append(g);
  }
}
function selectVehicle(name) {
  if (!game || game.paused || !wasReady) return;
  if (name !== game.vehicle) sound.setReversing(false);
  game.switchTo(name);
  canvas.focus({ preventScroll: true });
  sync();
}
function compass() {
  const heading = game.heading(),
    center = Math.round(heading / 5) * 5;
  const signature = center + ':' + Math.round(heading * 2);
  if (signature === lastHeading) return;
  lastHeading = signature;
  const root = $('bearings'),
    width = $('bearings').clientWidth;
  const labels = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  let html = '';
  for (let a = center - 30; a <= center + 30; a += 5) {
    const angle = ((a % 360) + 360) % 360;
    const major = angle % 15 === 0,
      cardinal = angle % 45 === 0;
    const x = width / 2 + ((a - heading) * width) / 53;
    html += `<span aria-hidden="true" class="bearing ${major ? '' : 'minor'} ${cardinal ? 'cardinal' : ''}" style="left:${x.toFixed(1)}px">${cardinal ? labels[angle / 45] : major ? String(angle).padStart(3, '0') : ''}</span>`;
  }
  root.innerHTML = html;
  root.parentElement.setAttribute(
    'aria-label',
    'Heading ' + (Math.round(heading) % 360) + ' degrees'
  );
}
function sync() {
  if (!game) return;
  const { excavator, truck, forklift, crane, bulldozer, skidSteer, vehicle } = game;
  const digging = vehicle === 'excavator',
    lifting = vehicle === 'forklift',
    craning = vehicle === 'crane',
    dozing = vehicle === 'bulldozer',
    loading = vehicle === 'skidSteer';
  const drivingTracks = digging && game.travelMode;
  const showDepth = digging && !drivingTracks;
  const layout = drivingTracks ? 'tracks' : vehicle;
  const instrument = digging || loading ? 'bucket' : vehicle;
  if (lastLayout !== layout) {
    lastLayout = layout;
    controlDeck(vehicle, drivingTracks);
    $('excavator-modes').hidden = !digging;
    $('dig-mode').setAttribute('aria-pressed', String(!drivingTracks));
    $('drive-mode').setAttribute('aria-pressed', String(drivingTracks));
    for (const name of vehicleOrder)
      $('choose-' + name).setAttribute('aria-pressed', String(name === vehicle));
    $('load-label').textContent = {
      excavator: 'Bucket load', forklift: 'Fork height', truck: 'Bed load', crane: 'Hook height', bulldozer: 'Blade',
      skidSteer: 'Bucket load',
    }[vehicle];
    document.querySelector('.progress-row').hidden = dozing;
    $('secondary-label').textContent = craning ? 'Trolley radius' : showDepth ? 'Dig depth' : 'Speed';
    $('secondary-note').textContent = craning ? 'FROM MAST' : showDepth ? 'BELOW GRADE' : 'GROUND SPEED';
    $('load-ticks').hidden = lifting;
    $('fork-spacing').hidden = !lifting;
    setIcon('load-icon', instrument);
    setIcon('action-icon', instrument);
    setIcon('secondary-icon', craning ? 'target' : showDepth ? 'depth' : 'gauge');
    $('hint').innerHTML =
      svg('mouse') +
      (digging
        ? `<span>Drag to look <b>·</b> ${touchInput ? 'Tap' : 'Click'} to aim</span>`
        : '<span>Drag to look around</span>');
  }
  const loaded = loading ? skidSteer.load > 0 : excavator.load > 0.001,
    aim = game.aimedTruck;
  const job = game.loaded < 1.999 ? 0 : game.hauled < 1.999 ? 1 : 2;
  let title = ['First haul', 'Deliver the load', 'Free excavation'][job];
  let description = [
    'Load 2.0 m³ of earth into the dump truck.',
    'Tip 2.0 m³ from the truck to make a spoil pile.',
    'Keep digging and hauling to shape North Yard.',
  ][job];
  let progress = Math.min(
    100,
    Math.round((job === 0 ? game.loaded : job === 1 ? game.hauled : 2) * 50)
  );
  let progressText = progress + '%';
  if (loading && job === 0)
    description = 'Drive into a pile with the bucket low and level. Raise it over the truck bed and tip to load 2.0 m³.';
  if (dozing) {
    title = 'Push a windrow';
    description = 'Drive forward with the blade down to push soil into a ridge. Raise it to travel.';
  }
  if (lifting || craning) {
    const count = game.palletsDelivered,
      total = game.freightCount,
      held = game.machines[vehicle].held;
    title = count === total ? 'Bay stocked' : 'Supply run';
    description =
      count === total
        ? 'All loaded pallets are in the striped bay.'
        : held
          ? `Carry the ${held.home.label.toLowerCase()} to the striped pallet bay.`
          : craning
            ? 'Lower the hook over a loaded pallet and attach it.'
            : 'Move the three loaded pallets into the striped bay.';
    progress = Math.round((count / total) * 100);
    progressText = `${count} / ${total}`;
  }
  let fraction, load, unit;
  if (digging || loading) {
    fraction = loading ? skidSteer.load / skidSteer.bucketCapacity : excavator.load / BUCKET_CAPACITY;
    load = Math.round(fraction * 100);
    unit = '%';
  } else if (vehicle === 'truck') {
    fraction = truck.fill / TRUCK_CAPACITY;
    load = truck.fill.toFixed(1);
    unit = 'm³';
  } else if (dozing) {
    fraction = bulldozer.bladeLift;
    load = fraction === 0 ? 'Down' : fraction === 1 ? 'Up' : Math.round(fraction * 100);
    unit = typeof load === 'number' ? '%' : '';
  } else {
    const height = craning ? crane.hookHeight : forklift.height;
    fraction = height / (craning ? MAX_HOOK_HEIGHT : MAX_FORK_HEIGHT);
    load = height.toFixed(1);
    unit = 'm';
  }
  const p = loading ? skidSteer.dischargePoint() : excavator.point();
  const secondary = craning ? crane.radius.toFixed(1) : showDepth
    ? game.terrain.depth(p.x, p.z).toFixed(1)
    : String(Math.round(Math.abs(game.machines[vehicle].speed) * 3.6));
  let action,
    disabled = false;
  if (lifting) {
    disabled = forklift.target !== null;
    action = disabled
      ? forklift.target < forklift.height
        ? 'Setting down…'
        : 'Lifting…'
      : forklift.held
        ? 'Set down pallet'
        : 'Pick up pallet';
  } else if (craning) action = crane.held ? 'Unhook pallet' : 'Hook pallet';
  else if (dozing) action = bulldozer.bladeRaised ? 'Lower blade' : 'Raise blade';
  else if (vehicle === 'truck') action = truck.tipping ? 'Lower bed' : 'Tip bed';
  else if (loading && skidSteer.dumping) {
    action = 'Emptying…';
    disabled = true;
  } else if (digging && game.anim) {
    action = { aim: 'Aiming…', scoop: 'Scooping…', dump: 'Emptying…' }[game.anim.name];
    disabled = true;
  } else if (!loaded) action = 'Scoop soil';
  else action = truck.insideBed(p.x, p.z, loading ? 0.035 : 0.05) ? 'Load truck' : 'Dump soil';
  const ticks = Math.round(fraction * 10);
  const spacing = lifting ? Math.round(forklift.spacing * 100) : null;
  const armLift = loading ? Math.round(skidSteer.lift * 100) : null;
  const trackHeading = drivingTracks
    ? ((Math.round((-excavator.chassis.rotation.y * 180) / Math.PI) % 360) + 360) % 360
    : null;
  const signature = [
    layout,
    load,
    secondary,
    ticks,
    spacing,
    armLift,
    trackHeading,
    title,
    description,
    progressText,
    action,
    disabled,
    loaded,
    aim,
  ].join('|');
  if (signature !== hudSignature) {
    hudSignature = signature;
    $('task-title').textContent = title;
    $('task-description').textContent = description;
    $('task-progress').style.width = progress + '%';
    $('task-percent').textContent = progressText;
    document.querySelector('.progress-track').setAttribute('aria-valuenow', String(progress));
    $('load-value').innerHTML = load + `<span>${unit}</span>`;
    $('secondary-value').innerHTML = secondary + `<span>${showDepth || craning ? 'm' : 'km/h'}</span>`;
    if (drivingTracks)
      $('secondary-note').textContent = `TRACKS ${String(trackHeading).padStart(3, '0')}°`;
    if (loading) $('secondary-note').textContent = `LIFT ARMS ${armLift}%`;
    if (lifting) $('fork-spacing').textContent = `SPACING ${spacing} cm`;
    [...$('load-ticks').children].forEach((el, i) => el.classList.toggle('on', i < ticks));
    $('action-label').textContent = action;
    $('action').disabled = disabled;
    $('action').title = action + ' (Space)';
    const assist = $('aim-assist');
    assist.hidden = !digging || !!game.anim || (!loaded && !aim);
    assist.querySelector('span').textContent = loaded ? 'Aim at truck bed' : 'Return to dig area';
  }
  compass();
}
// Each finger and physical key owns its press until that input ends.
const heldInputs = new Map();
function clearHeld() {
  heldInputs.clear();
  game?.clearInput();
  document.querySelectorAll('.held').forEach((b) => b.classList.remove('held'));
}
const guide = `<p>Click the ground or the truck to position the bucket. Drag the view to look around the cab.</p><h3>Excavator</h3><p>Choose Dig or Drive, or press T to switch. In Drive, the tracks keep their heading when you swing the cab. Press C to face forward along them.</p><dl><div><dt>Drive forward / reverse</dt><dd>W / S</dd></div><div><dt>Turn tracks left / right</dt><dd>A / D</dd></div><div><dt>Swing cab while driving</dt><dd>Q / E</dd></div></dl><h3>Dig controls</h3><dl><div><dt>Swing left / right</dt><dd>A / D</dd></div><div><dt>Raise / lower boom</dt><dd>W / S</dd></div><div><dt>Extend / retract stick</dt><dd>↑ / ↓</dd></div><div><dt>Curl / open bucket</dt><dd>Q / E</dd></div><div><dt>Scoop or dump soil</dt><dd>Space</dd></div></dl><h3>Dump truck</h3><dl><div><dt>Drive / reverse</dt><dd>W / S</dd></div><div><dt>Steer left / right</dt><dd>A / D</dd></div><div><dt>Tip / lower bed when stopped</dt><dd>Space</dd></div></dl><h3>Forklift</h3><p>Approach from any of the four sides. Match the fork spacing to the openings and drive straight in with the forks low. The spacing gauge measures between the centers of the forks. Back clear of the pallet to use the full range. Lift it, carry it to the striped bay, then lower it onto the ground.</p><dl><div><dt>Drive / reverse</dt><dd>W / S</dd></div><div><dt>Steer left / right</dt><dd>A / D</dd></div><div><dt>Raise / lower forks</dt><dd>↑ / ↓</dd></div><div><dt>Narrow / spread forks</dt><dd>Q / E</dd></div><div><dt>Pick up / set down when stopped</dt><dd>Space</dd></div></dl><h3>Tower crane</h3><p>The hook starts over the bagged cement. Attach the pallet, lift it clear, then swing it over the striped bay. Lower it to the ground and unhook it to count the delivery.</p><dl><div><dt>Slew left / right</dt><dd>A / D</dd></div><div><dt>Trolley out / in</dt><dd>W / S</dd></div><div><dt>Raise / lower hook</dt><dd>↑ / ↓</dd></div><div><dt>Hook / unhook pallet</dt><dd>Space</dd></div></dl><h3>Bulldozer</h3><p>Start with the blade down and drive into the dirt pile ahead. The blade cuts a path and leaves a ridge of loose soil. Raise the blade or reverse to leave the ridge in place.</p><dl><div><dt>Drive / reverse</dt><dd>W / S</dd></div><div><dt>Pivot tracks left / right</dt><dd>A / D</dd></div><div><dt>Raise / lower blade</dt><dd>Space</dd></div></dl>
<h3>Tracked skid steer</h3><p>Lower the bucket, level its cutting edge, and drive forward into a pile. The bucket fills as it cuts into the soil. Hold ← to curl it back for travel, then hold → to tip the load onto open ground. To load the truck, raise the arms and tip when the marker is inside the bed.</p><dl><div><dt>Drive / reverse</dt><dd>W / S</dd></div><div><dt>Pivot tracks left / right</dt><dd>A / D</dd></div><div><dt>Raise / lower lift arms</dt><dd>↑ / ↓</dd></div><div><dt>Curl / tip bucket</dt><dd>← / →</dd></div><div><dt>Automatic scoop / dump</dt><dd>Space</dd></div></dl>
<h3>All vehicles</h3><dl><div><dt>Switch cab</dt><dd>V</dd></div><div><dt>Toggle fullscreen</dt><dd>F</dd></div><div><dt>Center view</dt><dd>C</dd></div><div><dt>Pause</dt><dd>P / Esc</dd></div></dl>`;
function savedTime(time) {
  return new Date(time).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}
async function loadSavedSite(continueLatest = false) {
  const [manual, automatic] = await Promise.all([readSiteSave(), readSiteSave('autosave')]);
  savedAt = manual?.savedAt ?? null;
  autosavedAt = automatic?.savedAt ?? null;
  const newestIsAuto = automatic !== undefined && (manual === undefined || autosavedAt > savedAt);
  const candidates = continueLatest && newestIsAuto ? [automatic, manual] : [manual, automatic];
  let loadError;
  for (const state of candidates) {
    if (state === undefined) continue;
    try {
      restoreSite(game, state);
    } catch (error) {
      if (!continueLatest) throw error;
      loadError ??= error;
      if (state === automatic) autosavedAt = null;
      else savedAt = null;
      continue;
    }
    autosaveElapsed = 0;
    lastAutosaveKey = state === automatic ? siteChangeKey(game) : null;
    const kind = state === automatic ? 'autosave' : 'save';
    return `Loaded your ${kind} from ${savedTime(state.savedAt)}.`;
  }
  if (loadError) throw loadError;
  return null;
}
function saveProblem(error, action) {
  if (error instanceof SiteSaveError) return error.message;
  if (error?.name === 'QuotaExceededError')
    return 'Browser storage is full. Free space and try again.';
  return `Could not ${action} the site. Check that this browser allows site storage and try again.`;
}
function readAutosavePreference() {
  try {
    return localStorage.getItem(autosavePreference) !== 'false';
  } catch {
    return false;
  }
}
function showAutosaveSetting() {
  $('autosave').checked = autosaveEnabled;
  const detail = autosavedAt === null
    ? 'Keeps a separate checkpoint while you play.'
    : 'Last autosave · ' + savedTime(autosavedAt);
  $('autosave-detail').textContent = autosaveError || detail;
  const load = $('load-site');
  if (load && !saveBusy) load.disabled = savedAt === null && autosavedAt === null;
}
function setAutosaveEnabled(enabled) {
  autosaveEnabled = enabled;
  autosaveElapsed = 0;
  lastAutosaveKey = null;
  autosaveError = '';
  showAutosaveSetting();
}
$('autosave').addEventListener('change', (event) => {
  const enabled = event.target.checked;
  try {
    localStorage.setItem(autosavePreference, String(enabled));
    setAutosaveEnabled(enabled);
  } catch {
    autosaveError = 'Could not store the autosave setting in this browser.';
    showAutosaveSetting();
  }
});
window.addEventListener('storage', (event) => {
  if (event.key !== autosavePreference && event.key !== null) return;
  setAutosaveEnabled(readAutosavePreference());
  // An idle tab should only write over another tab's checkpoint after its own yard changes.
  if (autosaveEnabled && wasReady) lastAutosaveKey = siteChangeKey(game);
});
async function saveAutomatically() {
  try {
    const key = siteChangeKey(game);
    if (key === lastAutosaveKey) return;
    const state = captureSite(game);
    await writeSiteSave(state, 'autosave');
    autosavedAt = state.savedAt;
    lastAutosaveKey = key;
    autosaveError = '';
  } catch (error) {
    const message = saveProblem(error, 'autosave');
    if (message !== autosaveError && !dialog.open) notice(message);
    autosaveError = message;
  }
  showAutosaveSetting();
}
function advanceAutosave(elapsedMs) {
  if (!autosaveEnabled) return;
  autosaveElapsed += elapsedMs;
  if (autosaveElapsed < autosaveIntervalMs) return;
  autosaveElapsed %= autosaveIntervalMs;
  if (!autosaveWrite) {
    autosaveWrite = saveAutomatically().finally(() => {
      autosaveWrite = null;
    });
  }
}
async function useSave(action) {
  if (saveBusy) return;
  saveBusy = true;
  const dialogControls = dialog.querySelectorAll('button, input');
  const focused = document.activeElement;
  for (const control of dialogControls) control.disabled = true;
  $('save-status').textContent = action === 'save' ? 'Saving site…' : 'Loading site…';
  let message;
  try {
    await autosaveWrite;
    if (action === 'save') {
      const state = captureSite(game);
      await writeSiteSave(state);
      savedAt = state.savedAt;
      message = 'Site saved in this browser · ' + savedTime(savedAt);
    } else {
      message = await loadSavedSite();
      if (message) {
        sync();
        game.render();
      } else message = 'There is no saved site in this browser.';
    }
    saveError = '';
  } catch (error) {
    saveError = saveProblem(error, action);
    message = saveError;
  } finally {
    saveBusy = false;
    for (const control of dialogControls) control.disabled = false;
    showAutosaveSetting();
    $('save-status').textContent = message;
    focused?.focus({ preventScroll: true });
  }
}
function setPanel(next, message) {
  if (!wasReady || saveBusy) return;
  game.paused = true;
  clearHeld();
  pointer = null;
  canvas.classList.remove('dragging');
  sound.pause(true);
  $('dialog-tag').textContent = next === 'guide' ? 'FIELD MANUAL' : 'NORTH YARD';
  $('dialog-heading').textContent =
    next === 'guide'
      ? 'Operator guide'
      : next === 'reset'
        ? 'Restart the site?'
        : 'Simulation paused';
  $('dialog-body').innerHTML =
    next === 'guide'
      ? guide
      : next === 'reset'
        ? '<p>Restarting clears the excavation, all vehicle loads, pallet positions, and site progress.</p>' +
          (savedAt ? '<p>You can return to your last save from the pause menu.</p>' : '')
        : '<p id="save-status" role="status"></p>';
  $('autosave-setting').hidden = next !== 'pause';
  if (next === 'pause') {
    const slot = savedAt === null
      ? 'Save site creates a manual checkpoint in this browser.'
      : 'Last manual save · ' + savedTime(savedAt);
    $('save-status').textContent = message || saveError || slot;
  }
  $('dialog-actions').replaceChildren();
  const make = (label, fn, primary = false) => {
    const b = document.createElement('button');
    b.textContent = label;
    b.classList.toggle('primary', primary);
    b.addEventListener('click', fn);
    $('dialog-actions').append(b);
    return b;
  };
  if (next === 'reset') {
    make('Keep playing', closePanel, true);
    make('Restart site', () => {
      game.reset();
      autosaveElapsed = 0;
      hudSignature = '';
      lastLayout = '';
      closePanel();
      sync();
      notice('North Yard restarted.');
    });
  } else {
    make(next === 'guide' ? 'Back to cab' : 'Resume', closePanel, true);
    if (next === 'pause') {
      make('Restart site', () => setPanel('reset'));
      make('Save site', () => useSave('save'));
      const load = make('Load site', () => useSave('load'));
      load.id = 'load-site';
      showAutosaveSetting();
    }
  }
  if (!dialog.open) dialog.showModal();
}
function closePanel() {
  if (saveBusy) return;
  if (dialog.open) dialog.close();
  if (game) game.paused = false;
  sound.pause(false);
  clearHeld();
  canvas.focus({ preventScroll: true });
  lastTime = undefined;
}
async function toggleSound() {
  try {
    const on = await sound.toggle();
    setIcon('sound', on ? 'sound' : 'mute');
    $('sound').setAttribute('aria-pressed', String(on));
    const label = on ? 'Mute sound' : 'Enable sound';
    $('sound').title = label + ' (M)';
    $('sound').setAttribute('aria-label', label);
  } catch {
    notice('Audio is unavailable in this browser.');
  }
}
let expandedInWindow = false,
  changingScreen = false;
const nativeFullscreen = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
function syncFullscreen() {
  const active = nativeFullscreen() || expandedInWindow;
  document.documentElement.classList.toggle('immersive', active);
  const button = $('fullscreen');
  const label = expandedInWindow
    ? 'Exit expanded view'
    : active
      ? 'Exit fullscreen'
      : 'Enter fullscreen';
  button.setAttribute('aria-pressed', String(active));
  button.setAttribute('aria-label', label);
  button.title = label + ' (F)';
  setIcon('fullscreen', active ? 'exit-fullscreen' : 'fullscreen');
}
async function toggleFullscreen() {
  if (changingScreen) return;
  changingScreen = true;
  const root = document.documentElement;
  try {
    if (nativeFullscreen()) {
      const exit = document.exitFullscreen || document.webkitExitFullscreen;
      await exit.call(document);
    } else if (expandedInWindow) {
      expandedInWindow = false;
    } else {
      const enter = root.requestFullscreen || root.webkitRequestFullscreen;
      const enabled = document.fullscreenEnabled ?? document.webkitFullscreenEnabled;
      if (enter && enabled !== false) {
        try {
          await enter.call(root);
        } catch {
          expandedInWindow = true;
        }
      } else expandedInWindow = true;
      if (expandedInWindow) notice('Game expanded to fill this window.');
    }
  } catch {
    if (nativeFullscreen()) notice('Use your browser’s fullscreen control to exit.');
  } finally {
    changingScreen = false;
    syncFullscreen();
    if (!dialog.open) canvas.focus({ preventScroll: true });
  }
}
document.addEventListener('fullscreenchange', syncFullscreen);
document.addEventListener('webkitfullscreenchange', syncFullscreen);
$('fullscreen').onclick = toggleFullscreen;
syncFullscreen();
function unlockSound() {
  if (sound.enabled && !sound.paused && sound.ctx?.state !== 'running') {
    sound.unlock().catch(() => {});
  }
}
// Browsers require a player gesture before the engine and reverse alarm can play.
document.addEventListener(
  'pointerup',
  (event) => {
    if (wasReady && !dialog.open && !event.target.closest?.('#sound, #help, #pause')) unlockSound();
  },
  true
);
$('load-ticks').innerHTML = '<i></i>'.repeat(10);
for (const name of vehicleOrder) $('choose-' + name).onclick = () => selectVehicle(name);
for (const [id, drive] of [
  ['dig-mode', false],
  ['drive-mode', true],
]) {
  $(id).onclick = () => {
    if (!wasReady) return;
    game.setTravelMode(drive);
    canvas.focus({ preventScroll: true });
  };
}
$('action').onclick = () => {
  if (wasReady) game.action();
};
$('aim-assist').onclick = () => game.aimPreset();
$('sound').onclick = toggleSound;
$('pause').onclick = () => setPanel('pause');
$('help').onclick = () => setPanel('guide');
$('close-dialog').onclick = closePanel;
dialog.addEventListener('cancel', (e) => {
  e.preventDefault();
  closePanel();
});
dialog.addEventListener('click', (e) => {
  if (e.target !== dialog) return;
  const r = dialog.getBoundingClientRect();
  if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
    closePanel();
});
const bucketArrow = (code) => code === 'ArrowLeft' || code === 'ArrowRight';
const movement = new Set([
  'KeyA', 'KeyD', 'KeyW', 'KeyS', 'KeyQ', 'KeyE', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
]);
function press(code, source = code) {
  if (!wasReady || game.paused) return;
  if (code === 'KeyC') {
    game.centerView();
    return;
  }
  if (code === 'KeyT') {
    game.setTravelMode(!game.travelMode);
    return;
  }
  if (code === 'KeyV') {
    selectVehicle(vehicleOrder[(vehicleOrder.indexOf(game.vehicle) + 1) % vehicleOrder.length]);
    return;
  }
  if (!movement.has(code)) return;
  if (
    game.vehicle === 'truck' &&
    (code === 'KeyW' || code === 'KeyS') &&
    (game.truck.tipping || game.truck.tip > 0.02)
  )
    notice('Lower the bed to drive.');
  heldInputs.set(source, { code, startedAt: performance.now(), simTime: game.time });
  game.keys.add(code);
  document.querySelector(`[data-key="${code}"]`)?.classList.add('held');
}
function release(source, allowTapStep = false) {
  const input = heldInputs.get(source);
  if (!input) return;
  heldInputs.delete(source);
  const { code, startedAt, simTime } = input;
  for (const other of heldInputs.values()) {
    if (other.code === code) return;
  }
  // A quick tap can land entirely between simulation frames.
  const tapStep = bucketArrow(code) ? simTime === game.time
    : allowTapStep && performance.now() - startedAt < 80 && !game.anim;
  if (tapStep && !game.paused) game.tick(0.065);
  game.keys.delete(code);
  document.querySelector(`[data-key="${code}"]`)?.classList.remove('held');
}
window.addEventListener('keydown', (e) => {
  if (!wasReady || e.ctrlKey || e.metaKey || e.altKey) return;
  const code = e.code;
  if (
    code === 'KeyF' ||
    (code === 'Escape' && !dialog.open && (nativeFullscreen() || expandedInWindow))
  ) {
    e.preventDefault();
    if (!e.repeat) toggleFullscreen();
    return;
  }
  if (dialog.open) {
    if (code === 'KeyP' || code === 'KeyH') {
      e.preventDefault();
      closePanel();
    }
    return;
  }
  if (bucketArrow(code) && game.vehicle !== 'skidSteer') return;
  if (
    code === 'Space' &&
    e.target instanceof HTMLButtonElement &&
    !e.target.classList.contains('keycap') &&
    e.target !== $('action')
  )
    return;
  if (
    !movement.has(code) &&
    !['Space', 'KeyV', 'KeyC', 'KeyT', 'KeyP', 'KeyH', 'KeyM', 'Escape'].includes(code)
  )
    return;
  e.preventDefault();
  if (e.repeat) return;
  if (movement.has(code) || ['Space', 'KeyV', 'KeyC'].includes(code)) unlockSound();
  if (code === 'KeyP' || code === 'Escape') setPanel('pause');
  else if (code === 'KeyH') setPanel('guide');
  else if (code === 'KeyM') toggleSound();
  else if (code === 'Space') game.action();
  else press(code);
});
window.addEventListener('keyup', (e) => release(e.code));
window.addEventListener('blur', clearHeld);
window.addEventListener('pagehide', clearHeld);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) clearHeld();
  sound.pause(document.hidden || !!game?.paused);
  lastTime = undefined;
});
$('control-groups').addEventListener('pointerdown', (e) => {
  const b = e.target.closest('button');
  if (!b || e.button !== 0) return;
  e.preventDefault();
  b.setPointerCapture(e.pointerId);
  press(b.dataset.key, e.pointerId);
});
window.addEventListener('pointerup', (e) => release(e.pointerId, true), true);
window.addEventListener('pointercancel', (e) => release(e.pointerId), true);
window.addEventListener('lostpointercapture', (e) => release(e.pointerId), true);
$('control-groups').addEventListener('click', (e) => {
  if (e.detail !== 0 || !wasReady) return;
  const b = e.target.closest('button');
  if (!b) return;
  press(b.dataset.key, b);
  if (movement.has(b.dataset.key)) game.tick(0.1);
  release(b);
});
let pointer = null;
canvas.addEventListener('pointerdown', (e) => {
  if (!wasReady || game.paused || e.button > 0) return;
  canvas.focus({ preventScroll: true });
  canvas.setPointerCapture(e.pointerId);
  pointer = {
    id: e.pointerId,
    x: e.clientX,
    y: e.clientY,
    lastX: e.clientX,
    lastY: e.clientY,
    drag: false,
  };
});
canvas.addEventListener('pointermove', (e) => {
  if (!pointer || e.pointerId !== pointer.id) return;
  if (!pointer.drag && Math.hypot(e.clientX - pointer.x, e.clientY - pointer.y) > 4) {
    pointer.drag = true;
    canvas.classList.add('dragging');
  }
  if (pointer.drag) game.look(e.clientX - pointer.lastX, e.clientY - pointer.lastY);
  pointer.lastX = e.clientX;
  pointer.lastY = e.clientY;
});
canvas.addEventListener('pointerup', (e) => {
  if (!pointer || e.pointerId !== pointer.id) return;
  if (!pointer.drag) game.pick(e.clientX, e.clientY);
  pointer = null;
  canvas.classList.remove('dragging');
});
canvas.addEventListener('pointercancel', () => {
  pointer = null;
  canvas.classList.remove('dragging');
});
try {
  game = new Simulation(canvas, { notice, changed: sync, sound: (kind) => sound.effect(kind) });
  new ResizeObserver(() => {
    game.resize();
    lastHeading = '';
    if (wasReady && game.paused) game.render();
  }).observe(canvas);
  await game.ready;
  let restored;
  try {
    restored = await loadSavedSite(true);
  } catch (error) {
    saveError = saveProblem(error, 'load');
    lastAutosaveKey = siteChangeKey(game);
    notice(saveError);
  }
  game.render();
  wasReady = true;
  sync();
  $('loading').classList.add('done');
  if (restored) setPanel('pause', restored);
  let hudTime = 0;
  const frame = (time) => {
    const elapsedMs = lastTime === undefined ? 0 : Math.max(0, time - lastTime);
    lastTime = time;
    if (!document.hidden && !game.paused) {
      const dt = Math.min(0.12, elapsedMs / 1000);
      game.tick(dt);
      advanceAutosave(elapsedMs);
      hudTime += dt;
      if (hudTime > 0.055) {
        hudTime = 0;
        sync();
        sound.update(
          game.vehicle,
          game.vehicle === 'truck' || game.vehicle === 'forklift'
            ? Math.min(1, Math.abs(game.machines[game.vehicle].speed) / 5)
            : game.anim || game.keys.size
              ? 0.72
              : 0,
          game.machines[game.vehicle].speed || 0
        );
      }
      game.render();
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
} catch (error) {
  console.error(error);
  $('loading').innerHTML =
    '<span>North Yard needs WebGL 2. Enable hardware acceleration and reload to enter the cab.</span>';
}
