import * as T from 'three';
import { makeCanvasTexture } from './model.js';

// Calibration points in north-yard-sky.jpg, measured on its 4096 × 2048 panorama.
// Each column gives the pavement contact row, the top of the facade, and roof depth in metres.
// At either end of the hangars the optional last value places the adjacent trees behind the roof.
const horizon = [
  [0, 1057, 530, 0],
  [340, 1058, 530, 0],
  [720, 1043, 690, 0],
  [1050, 1049, 690, 0],
  [1450, 1060, 680, 0],
  [1840, 1050, 720, 0],
  [2300, 1046, 700, 0],
  [2452, 1045, 934, 0, 18],
  [2454, 1045, 934, 18],
  [2543, 1049, 902, 18],
  [2648, 1053, 907, 18],
  [2774, 1059, 942, 16],
  [2780, 1059, 935, 22],
  [3138, 1064, 900, 22],
  [3450, 1057, 948, 22],
  [3490, 1055, 956, 18],
  [3500, 1055, 956, 0, 18],
  [3660, 1058, 500, 0],
  [3890, 1060, 500, 0],
  [4096, 1057, 530, 0],
];
const width = 4096,
  height = 2048,
  eye = 3.8,
  pavement = -0.075;
const elevation = (row) => (0.5 - row / height) * Math.PI;

function apronMaterial(panorama, photo) {
  // Beyond the fence the low-angle photograph has very little detail along the ground.
  // Use aggregate from its foreground at a fixed metre scale across the concrete slabs.
  const aggregate = makeCanvasTexture(256, 128, (ctx, w, h) =>
    ctx.drawImage(panorama.image, 2800, 1470, 512, 170, 0, 0, w, h)
  );
  aggregate.wrapS = aggregate.wrapT = T.MirroredRepeatWrapping;
  const apron = photo.clone();
  apron.onBeforeCompile = (shader) => {
    shader.uniforms.aggregate = { value: aggregate };
    shader.vertexShader =
      'attribute float edgeDistance; varying float vEdge; varying vec2 vPaving;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n vEdge = edgeDistance; vPaving = position.xz;'
      );
    shader.fragmentShader =
      'uniform sampler2D aggregate; varying float vEdge; varying vec2 vPaving;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
        vec3 site = texture2D(map, vMapUv).rgb;
        vec3 macro = texture2D(map, vMapUv, 1.8).rgb;
        vec3 stone = texture2D(aggregate, vPaving / vec2(4.7, 2.9)).rgb;
        float grit = clamp(0.44 + 7.5 * dot(stone, vec3(.3,.59,.11)), .55, 1.5);
        float grass = smoothstep(.012, .065, macro.g - macro.b)
                    * smoothstep(-.014, .018, macro.g - macro.r);
        vec3 concrete = mix(vec3(.155,.148,.137), macro, .47);
        vec3 verge = mix(vec3(.128,.144,.062), macro, .4);
        vec2 slab = vec2(6.1, 5.2);
        vec2 joint = abs(fract(vPaving / slab + .5) - .5) * slab;
        float d = min(joint.x, joint.y);
        float seam = 1.0 - smoothstep(.012, .04 + fwidth(d), d);
        concrete *= mix(.93, 1.06, rand(floor(vPaving / slab))) * (1.0 - seam * .32);
        vec3 surface = mix(concrete, verge, grass) * grit;
        diffuseColor.rgb *= mix(site, surface, smoothstep(0.0, 3.0, vEdge));`
      );
  };
  return apron;
}

export function makeAirfield(panorama, rotation, yardHalfSize) {
  const positions = [],
    uvs = [],
    edgeDistances = [],
    groundIndices = [],
    indices = [];
  const roofPositions = [],
    roofUvs = [],
    roofIndices = [];
  const columns = new Set(horizon.map(([column]) => column));
  for (let x = 0; x <= width; x += 16) columns.add(x);
  let segment = 0,
    previous = -1,
    previousRoof = -1,
    previousDepth = 0;
  for (const column of [...columns].sort((a, b) => a - b)) {
    while (column > horizon[segment + 1][0]) segment++;
    const a = horizon[segment],
      b = horizon[segment + 1];
    const t = (column - a[0]) / (b[0] - a[0]);
    const roofDepth = T.MathUtils.lerp(a[3], b[3], t);
    const backdropDepth = T.MathUtils.lerp(a[4] ?? a[3], b[4] ?? b[3], t);
    const u = column / width,
      angle = (u - 0.5) * Math.PI * 2;
    const dx = Math.cos(angle),
      dz = Math.sin(angle);
    const r0 = (pavement - eye) / Math.tan(elevation(a[1]));
    const r1 = (pavement - eye) / Math.tan(elevation(b[1]));
    const span = ((b[0] - a[0]) * 2 * Math.PI) / width;
    // Intersect the bearing with the straight segment between measured facade corners.
    const front =
      (r0 * r1 * Math.sin(span)) / (r1 * Math.sin(span * (1 - t)) + r0 * Math.sin(span * t));
    const radius = front + backdropDepth - roofDepth;
    const baseAngle = Math.atan2(pavement - eye, radius);
    const roofRow = T.MathUtils.lerp(a[2], b[2], t),
      trim = Math.min(4, roofDepth);
    const topAngle = elevation(roofRow + trim),
      skyStart = elevation(roofRow - trim);
    const top = eye + radius * Math.tan(topAngle);
    const start = positions.length / 3;
    const vertex = (r, y, pitch) => {
      positions.push(dx * r, y, dz * r);
      uvs.push(u, 0.5 + pitch / Math.PI);
      edgeDistances.push(Math.max(0, radius - r));
    };

    // The apron is horizontal and meets the photographed walls and trees at their feet.
    const worldAngle = angle - rotation;
    const insideEdge =
      (yardHalfSize - 0.4) /
      Math.max(Math.abs(Math.cos(worldAngle)), Math.abs(Math.sin(worldAngle)));
    for (let i = 0; i <= 16; i++) {
      const r = T.MathUtils.lerp(insideEdge, radius, i / 16);
      vertex(r, pavement, Math.atan2(pavement - eye, r));
    }
    const floorEnd = positions.length / 3;
    for (let i = 1; i <= 8; i++) {
      const pitch = T.MathUtils.lerp(baseAngle, topAngle, i / 8);
      vertex(radius, eye + radius * Math.tan(pitch), pitch);
    }
    const roofEdge = positions.length / 3;
    const back = radius + roofDepth;
    const roofStart = roofPositions.length / 3;
    for (const r of [radius, back]) {
      roofPositions.push(dx * r, top, dz * r);
      roofUvs.push(angle * 17, (r - radius) / 3);
    }
    if (previousRoof >= 0 && (roofDepth || previousDepth)) {
      roofIndices.push(
        previousRoof,
        roofStart,
        previousRoof + 1,
        roofStart,
        roofStart + 1,
        previousRoof + 1
      );
    }
    previousRoof = roofStart;
    previousDepth = roofDepth;

    // From the back of the roof (or tree line), ease the distant sky out to the horizon dome.
    for (let i = 0; i <= 16; i++) {
      const pitch = T.MathUtils.lerp(skyStart, Math.PI / 2, i / 16);
      const sky = T.MathUtils.smoothstep(pitch, 0.85, 1.35);
      const r = T.MathUtils.lerp(back, 480 * Math.cos(pitch), sky);
      const y = T.MathUtils.lerp(
        top + back * (Math.tan(pitch) - Math.tan(skyStart)),
        eye + 480 * Math.sin(pitch),
        sky
      );
      vertex(r, y, pitch);
    }
    for (let p = start + 1; previous >= 0 && p < positions.length / 3; p++) {
      if (p === roofEdge) continue;
      const q = previous + p - start;
      const triangles = p < floorEnd ? groundIndices : indices;
      triangles.push(q - 1, p - 1, q, p - 1, p, q);
    }
    previous = start;
  }

  function geometry(points, texcoords, triangles) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(points, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(texcoords, 2));
    g.setIndex(triangles);
    return g;
  }
  const surroundings = new T.Group();
  surroundings.name = 'Airfield surroundings';
  surroundings.rotation.y = rotation;
  const photo = new T.MeshBasicMaterial({
    map: panorama,
    color: new T.Color().setScalar(1.02),
    side: T.DoubleSide,
    fog: false,
    toneMapped: false,
  });
  const site = geometry(positions, uvs, groundIndices.concat(indices));
  site.setAttribute('edgeDistance', new T.Float32BufferAttribute(edgeDistances, 1));
  site.addGroup(0, groundIndices.length, 0);
  site.addGroup(groundIndices.length, indices.length, 1);
  surroundings.add(new T.Mesh(site, [apronMaterial(panorama, photo), photo]));

  // The crane can see the tops of both hangars. Use the airfield's corrugated cladding on them.
  const cladding = makeCanvasTexture(128, 64, (ctx, w, h) =>
    ctx.drawImage(panorama.image, 3034, 1009, 96, 30, 0, 0, w, h)
  );
  cladding.wrapS = cladding.wrapT = T.RepeatWrapping;
  const roof = geometry(roofPositions, roofUvs, roofIndices);
  roof.computeVertexNormals();
  surroundings.add(
    new T.Mesh(
      roof,
      new T.MeshStandardMaterial({
        map: cladding,
        roughness: 0.82,
        metalness: 0.18,
      })
    )
  );
  return surroundings;
}
