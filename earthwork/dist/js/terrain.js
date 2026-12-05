import * as T from 'three';
import { clamp, mix, mats } from './model.js';
import { TreadMarks } from './tread-marks.js';

function hash(a, b) {
  const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return x - Math.floor(x);
}
function noise(x, z) {
  const a = Math.floor(x),
    b = Math.floor(z);
  let u = x - a,
    w = z - b;
  u = u * u * (3 - 2 * u);
  w = w * w * (3 - 2 * w);
  return mix(mix(hash(a, b), hash(a + 1, b), u), mix(hash(a, b + 1), hash(a + 1, b + 1), u), w);
}
// Fraction of the remaining soil in a grid cell crossed by a forward-moving edge.
function sweptFraction(ahead, distance, contact) {
  const previous = clamp(ahead + distance + contact, 0, 2 * contact);
  return previous > 0 ? 1 - clamp(ahead + contact, 0, previous) / previous : 0;
}
const mounds = [
  [-11, -11, 3.9, 3.0, 2.05],
  [-13.4, -10.7, 2.7, 2.1, 1.18],
  [6.7, -12.5, 4.4, 3.15, 1.95],
  [9, -13.6, 2.9, 2.8, 1.6],
  [12.6, 4.5, 4.2, 3.8, 1.96],
  [14.1, 6.6, 3.0, 2.6, 1.47],
  [-12, 12, 4, 3, 2.45],
];
export class Terrain {
  constructor(scene, loader, anisotropy) {
    this.size = 64;
    this.treadMarks = new TreadMarks(this.size);
    this.half = 32;
    this.n = 240;
    this.step = this.size / this.n;
    this.stride = this.n + 1;
    const g = (this.geometry = new T.PlaneGeometry(this.size, this.size, this.n, this.n));
    g.rotateX(-Math.PI / 2);
    this.positions = g.attributes.position;
    this.base = new Float32Array(this.positions.count);
    this.disturbed = new Float32Array(this.positions.count);
    this.originalMix = new Float32Array(this.positions.count);
    const colors = new Float32Array(this.positions.count * 3);
    for (let i = 0; i < this.positions.count; i++) {
      const x = this.positions.getX(i),
        z = this.positions.getZ(i);
      let y = (noise(x * 0.8, z * 0.8) - 0.5) * 0.055 + (noise(x * 2.5, z * 2.5) - 0.5) * 0.022;
      let soil = 0.17 + noise(x * 0.23, z * 0.23) * 0.25;
      for (const [cx, cz, rx, rz, h] of mounds) {
        const r = Math.hypot((x - cx) / rx, (z - cz) / rz);
        if (r > 1.35) continue;
        const irregular =
          (noise(x * 1.2, z * 1.2) - 0.5) * 0.17 + (noise(x * 0.5, z * 0.5) - 0.5) * 0.28;
        const body = Math.max(0, 1 - r + irregular);
        y += h * body;
        soil = Math.max(soil, clamp(body * 5, 0, 1));
      }
      this.base[i] = y;
      this.positions.setY(i, y);
      this.originalMix[i] = this.disturbed[i] = soil;
      const tint = 0.85 + noise(x * 0.39, z * 0.39) * 0.17;
      colors.set([tint, tint * 0.975, tint * 0.95], 3 * i);
    }
    g.setAttribute('looseness', new T.BufferAttribute(this.disturbed, 1));
    g.setAttribute('color', new T.BufferAttribute(colors, 3));
    this.refresh();
    const tex = (name, color) => {
      const t = loader.load('./assets/' + name);
      t.wrapS = t.wrapT = T.RepeatWrapping;
      t.anisotropy = Math.min(8, anisotropy);
      if (color) t.colorSpace = T.SRGBColorSpace;
      return t;
    };
    const base = tex('yard-earth.jpg', true),
      normal = tex('yard-earth-normal.jpg', false),
      loose = tex('cut-soil.jpg', true),
      looseNormal = tex('cut-soil-normal.jpg', false);
    mats.soil.map = loose;
    mats.soil.color.set(0xb79a79);
    mats.soil.needsUpdate = true;
    base.repeat.set(12, 12);
    normal.repeat.copy(base.repeat);
    const mat = new T.MeshStandardMaterial({
      map: base,
      normalMap: normal,
      normalScale: new T.Vector2(0.5, 0.5),
      roughness: 0.96,
      vertexColors: true,
    });
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.looseSoil = { value: loose };
      shader.uniforms.looseNormals = { value: looseNormal };
      shader.uniforms.treadDepth = { value: this.treadMarks.texture };
      shader.vertexShader =
        'attribute float looseness; varying float vLoose; varying vec2 vSiteXZ;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\n vLoose=looseness; vSiteXZ=position.xz;'
        );
      shader.fragmentShader =
        'uniform sampler2D looseSoil; uniform sampler2D looseNormals; uniform sampler2D treadDepth; varying float vLoose; varying vec2 vSiteXZ;\n' +
        shader.fragmentShader.replace(
          '#include <map_fragment>',
          `
        vec2 uvSite=vMapUv; float f=clamp(vLoose,0.0,1.0);
        vec3 crust=texture2D(map,uvSite).rgb;
        vec3 earth=texture2D(looseSoil,vSiteXZ*.38).rgb * vec3(.87,.76,.68);
        vec3 ground=mix(crust,earth,f);
        float path=vSiteXZ.x+vSiteXZ.y*.32+sin(vSiteXZ.y*.16)*1.32+2.7;
        float tracks=1.0-smoothstep(.16,.29,abs(abs(path)-.93));
        float chevron=fract((vSiteXZ.y-vSiteXZ.x*.25+abs(abs(path)-.93)*.9)*4.2);
        float tread=tracks*(1.0-smoothstep(.28,.53,chevron))*(1.0-smoothstep(.38,.8,f));
        vec2 printUv = vSiteXZ / ${this.size.toFixed(1)} + 0.5;
        float impression = texture2D(treadDepth, printUv).r;
        vec2 lightStep = vec2(-0.76, 0.64) / ${this.treadMarks.resolution.toFixed(1)};
        float bevel = texture2D(treadDepth, printUv + lightStep).r
                    - texture2D(treadDepth, printUv - lightStep).r;
        ground *= mix(vec3(1.0), vec3(0.49, 0.43, 0.37), impression) + 0.23 * bevel;
        diffuseColor.rgb*=ground*(1.0-.20*tread-.05*tracks);
      `
        );
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <normal_fragment_maps>',
        T.ShaderChunk.normal_fragment_maps.replace(
          'texture2D( normalMap, vNormalMapUv ).xyz',
          'mix(texture2D(normalMap,vNormalMapUv).xyz,texture2D(looseNormals,vSiteXZ*.38).xyz,clamp(vLoose,0.0,1.0))'
        )
      );
    };
    this.mesh = new T.Mesh(g, mat);
    this.mesh.receiveShadow = true;
    this.mesh.castShadow = true;
    scene.add(this.mesh);
  }
  height(x, z, original = false) {
    const gx = clamp((x + this.half) / this.step, 0, this.n - 0.0001),
      gz = clamp((z + this.half) / this.step, 0, this.n - 0.0001);
    const ix = Math.floor(gx),
      iz = Math.floor(gz),
      i = iz * this.stride + ix;
    const at = (k) => (original ? this.base[k] : this.positions.getY(k));
    return mix(
      mix(at(i), at(i + 1), gx - ix),
      mix(at(i + this.stride), at(i + this.stride + 1), gx - ix),
      gz - iz
    );
  }
  depth(x, z) {
    return Math.max(0, this.height(x, z, true) - this.height(x, z));
  }
  toolPatch(edge, yaw, halfWidth, back, front) {
    const sin = Math.sin(yaw), cos = Math.cos(yaw);
    const middle = (front + back) / 2, halfLength = (front - back) / 2;
    const x = edge.x - sin * middle,
      z = edge.z - cos * middle;
    const rx = Math.abs(cos) * halfWidth + Math.abs(sin) * halfLength;
    const rz = Math.abs(sin) * halfWidth + Math.abs(cos) * halfLength;
    const ix0 = Math.max(1, Math.floor((x - rx + this.half) / this.step));
    const ix1 = Math.min(this.n - 1, Math.ceil((x + rx + this.half) / this.step));
    const iz0 = Math.max(1, Math.floor((z - rz + this.half) / this.step));
    const iz1 = Math.min(this.n - 1, Math.ceil((z + rz + this.half) / this.step));
    return { sin, cos, x, z, rx, rz, ix0, ix1, iz0, iz1 };
  }
  scoopBucket(edge, yaw, halfWidth, distance, room, canWork) {
    if (distance <= 0 || room <= 0) return 0;
    const contact = this.step * 0.8;
    const patch = this.toolPatch(edge, yaw, halfWidth, -distance - contact, contact);
    const { sin, cos, ix0, ix1, iz0, iz1 } = patch;
    // Small grade variations pass under a level bucket. A bank above the lip enters it.
    const floor = Math.max(-2.65, edge.y + 0.04);
    const cellArea = this.step ** 2;
    const cuts = new Map();
    let volume = 0;
    for (let iz = iz0; iz <= iz1; iz++) {
      for (let ix = ix0; ix <= ix1; ix++) {
        const i = iz * this.stride + ix, height = this.positions.getY(i);
        if (height <= floor) continue;
        const x = this.positions.getX(i), z = this.positions.getZ(i);
        const dx = x - edge.x, dz = z - edge.z;
        const across = Math.abs(dx * cos - dz * sin), ahead = -dx * sin - dz * cos;
        const coverage = clamp((halfWidth - across) / this.step, 0, 1);
        const depth = (height - floor) * coverage * sweptFraction(ahead, distance, contact);
        if (depth <= 0 || !canWork(x, z)) continue;
        cuts.set(i, depth);
        volume += depth * cellArea;
      }
    }
    if (!volume) return 0;
    const scooped = Math.min(volume, room);
    const fraction = scooped / volume;
    for (const [i, depth] of cuts) {
      const cut = depth * fraction;
      this.positions.setY(i, this.positions.getY(i) - cut);
      this.disturbed[i] = Math.min(1, this.disturbed[i] + cut * 8);
    }
    this.refreshToolPatch(patch, cuts);
    return scooped;
  }
  pushBlade(edge, yaw, halfWidth, distance, canWork) {
    if (distance <= 0) return 0;
    const contact = this.step * 0.8,
      reach = 2.7,
      spillWidth = 1.35;
    const spread = halfWidth + spillWidth, back = -Math.max(0.9, distance + contact);
    const patch = this.toolPatch(edge, yaw, spread, back, reach);
    const { sin, cos, ix0, ix1, iz0, iz1 } = patch;
    const cut = [],
      pile = [],
      spill = [];
    let available = 0,
      room = 0,
      sideRoom = 0;
    for (let iz = iz0; iz <= iz1; iz++) {
      for (let ix = ix0; ix <= ix1; ix++) {
        const i = iz * this.stride + ix;
        const wx = this.positions.getX(i),
          wz = this.positions.getZ(i);
        const dx = wx - edge.x,
          dz = wz - edge.z;
        const across = Math.abs(dx * cos - dz * sin),
          ahead = -dx * sin - dz * cos;
        if (ahead < back || ahead >= reach || across >= spread || !canWork(wx, wz)) continue;
        const height = this.positions.getY(i);
        if (across > halfWidth) {
          // With a full blade, excess earth flows past its ends into two low banks.
          const bank =
            (1 - (across - halfWidth) / spillWidth) * Math.max(0, 1 - Math.abs(ahead) / 1.65);
          const ceiling = Math.min(this.base[i] + 5, Math.max(this.base[i], edge.y) + 1.25 * bank);
          const capacity = (ceiling - height) * bank;
          if (capacity <= 0) continue;
          spill.push([i, capacity]);
          sideRoom += capacity;
        } else if (ahead <= contact) {
          const coverage = clamp((halfWidth - across) / this.step, 0, 1);
          const bite = (height - Math.max(-2.65, edge.y)) * coverage * sweptFraction(ahead, distance, contact);
          if (bite <= 0) continue;
          cut.push([i, bite]);
          available += bite;
        } else {
          // Most soil rolls forward, tapering toward the corners of the blade.
          const shoulder = clamp((halfWidth + 0.2 - across) / 0.65, 0, 1);
          const slope = (reach - ahead) / (reach - contact);
          const ridge = shoulder * slope;
          const ceiling = Math.min(this.base[i] + 5, Math.max(this.base[i], edge.y) + 1.55 * ridge);
          const capacity = (ceiling - height) * ridge;
          if (capacity <= 0) continue;
          pile.push([i, capacity]);
          room += capacity;
        }
      }
    }
    // Both sides use the same volume, including when an obstacle or a full pile limits the push.
    const forward = Math.min(available, room);
    const sideways = Math.min(available - forward, sideRoom);
    const transfer = forward + sideways;
    if (!transfer) return 0;
    const changed = new Set();
    const displace = (i, delta) => {
      this.positions.setY(i, this.positions.getY(i) + delta);
      this.disturbed[i] = Math.min(1, this.disturbed[i] + Math.abs(delta) * 8);
      changed.add(i);
    };
    const changes = [[cut, -transfer / available]];
    if (forward) changes.push([pile, forward / room]);
    if (sideways) changes.push([spill, sideways / sideRoom]);
    for (const [points, scale] of changes)
      for (const [i, weight] of points) displace(i, weight * scale);
    // Loose banks slump into adjacent low cells as the blade passes.
    const settle = (a, b) => {
      if (!changed.has(a) && !changed.has(b)) return;
      const difference = this.positions.getY(a) - this.positions.getY(b);
      const excess = Math.abs(difference) - this.step * 0.78;
      if (excess <= 0) return;
      const high = difference > 0 ? a : b,
        low = difference > 0 ? b : a;
      const slide = Math.min(excess / 2, distance, this.base[low] + 5 - this.positions.getY(low));
      if (
        slide <= 0 ||
        !canWork(this.positions.getX(low), this.positions.getZ(low)) ||
        !canWork(this.positions.getX(high), this.positions.getZ(high))
      )
        return;
      displace(high, -slide);
      displace(low, slide);
    };
    for (let iz = iz0; iz <= iz1; iz++) {
      for (let ix = ix0; ix <= ix1; ix++) {
        const i = iz * this.stride + ix;
        if (ix < ix1) settle(i, i + 1);
        if (iz < iz1) settle(i, i + this.stride);
      }
    }
    this.refreshToolPatch(patch, changed);
    return transfer * this.step ** 2;
  }
  refreshToolPatch({ x, z, rx, rz, ix0, ix1, iz0, iz1 }, changed) {
    this.treadMarks.paint(x, z, 0, rx + this.step / 2, rz + this.step / 2, (dx, dz, old) => {
      if (!old) return 0;
      const ix = Math.round((x + dx + this.half) / this.step);
      const iz = Math.round((z + dz + this.half) / this.step);
      return changed.has(iz * this.stride + ix) ? 0 : old;
    });
    // Update the edited rows and their neighboring vertex normals.
    const normal = this.geometry.attributes.normal,
      bounds = this.geometry.boundingBox;
    const at = (i) => this.positions.getY(i);
    const n = new T.Vector3();
    for (let iz = Math.max(1, iz0 - 1); iz <= Math.min(this.n - 1, iz1 + 1); iz++) {
      for (let ix = Math.max(1, ix0 - 1); ix <= Math.min(this.n - 1, ix1 + 1); ix++) {
        const i = iz * this.stride + ix;
        // Sum the six face normals around an interior vertex of the indexed plane.
        const dx = at(i - 1) - at(i + 1),
          dz = at(i - this.stride) - at(i + this.stride);
        const diagonal = at(i + this.stride - 1) - at(i - this.stride + 1);
        n.set(2 * dx + dz + diagonal, 6 * this.step, 2 * dz + dx - diagonal).normalize();
        normal.setXYZ(i, n.x, n.y, n.z);
        bounds.min.y = Math.min(bounds.min.y, at(i));
        bounds.max.y = Math.max(bounds.max.y, at(i));
      }
    }
    bounds.getBoundingSphere(this.geometry.boundingSphere);
    const first = (iz0 - 1) * this.stride + ix0 - 1;
    const count = (iz1 + 1) * this.stride + ix1 + 2 - first;
    for (const attr of [normal, this.positions, this.geometry.attributes.looseness]) {
      attr.addUpdateRange(first * attr.itemSize, count * attr.itemSize);
      attr.needsUpdate = true;
    }
  }
  move(x, z, volume, angle = 0) {
    if (!volume || Math.abs(x) > this.half - 2 || Math.abs(z) > this.half - 2) return 0;
    const digging = volume < 0,
      radius = digging ? 0.87 : Math.max(0.85, Math.cbrt(volume) * 1.22);
    const acrossRadius = radius * (digging ? 0.85 : 1),
      alongRadius = radius * (digging ? 1.25 : 1);
    const reach = radius * 1.25;
    const minX = Math.max(0, Math.floor((x - reach + this.half) / this.step)),
      maxX = Math.min(this.n, Math.ceil((x + reach + this.half) / this.step));
    const minZ = Math.max(0, Math.floor((z - reach + this.half) / this.step)),
      maxZ = Math.min(this.n, Math.ceil((z + reach + this.half) / this.step));
    const points = [];
    let sum = 0,
      actual = 0;
    const cs = Math.cos(angle),
      sn = Math.sin(angle);
    for (let iz = minZ; iz <= maxZ; iz++)
      for (let ix = minX; ix <= maxX; ix++) {
        const i = iz * this.stride + ix,
          dx = this.positions.getX(i) - x,
          dz = this.positions.getZ(i) - z;
        const across = cs * dx - sn * dz,
          along = sn * dx + cs * dz;
        const q = (across / acrossRadius) ** 2 + (along / alongRadius) ** 2;
        if (q >= 1) continue;
        const w = Math.pow(1 - q, 1.35);
        points.push([i, w]);
        sum += w;
      }
    if (!sum) return 0;
    const area = this.step ** 2;
    for (const [i, w] of points) {
      const old = this.positions.getY(i);
      const next = clamp(old + (volume * w) / (sum * area), -2.65, this.base[i] + 5);
      this.positions.setY(i, next);
      this.disturbed[i] = Math.min(1, this.disturbed[i] + Math.sqrt(w) * 0.92);
      actual += (next - old) * area;
    }
    if (actual) this.treadMarks.erase(x, z, angle, acrossRadius, alongRadius);
    this.refresh();
    return Math.abs(actual);
  }
  refresh() {
    for (const attr of [
      this.positions,
      this.geometry.attributes.looseness,
      this.geometry.attributes.normal,
    ]) {
      attr.clearUpdateRanges();
      attr.addUpdateRange(0, attr.array.length);
      attr.needsUpdate = true;
    }
    this.geometry.computeVertexNormals();
    this.geometry.computeBoundingSphere();
    this.geometry.computeBoundingBox();
  }
  setSurface(heights, looseness) {
    for (let i = 0; i < heights.length; i++) this.positions.setY(i, heights[i]);
    this.disturbed.set(looseness);
    this.refresh();
  }
  reset() {
    this.treadMarks.reset();
    this.setSurface(this.base, this.originalMix);
  }
}
