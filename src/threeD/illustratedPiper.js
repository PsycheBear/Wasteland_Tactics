import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData.js';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder.pure.js';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder.pure.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import '@babylonjs/core/Rendering/outlineRenderer.js';
import { getShelterModel } from './modelCatalog.js';

// Isolated visual pilot. This is not the default Piper or a roster-wide style.
const C = Object.freeze({ ink: '#342d29', skin: '#eadba7', skinShade: '#cdbb8b', coat: '#b9685d', coatShade: '#92524d', lapel: '#c98c78', scarf: '#c9b78c', scarfShade: '#a59069', hair: '#484442', hairShade: '#343333', cap: '#795f5b', capShade: '#614c49', pants: '#6d6657', boot: '#675344', belt: '#765742', metal: '#727a79', metalShade: '#4d5657', lip: '#985246', teeth: '#f4e7c2' });
const caches = new WeakMap();
let sequence = 0;
const clamp = (n, low, high) => Math.max(low, Math.min(high, n));
const node = (scene, parent, name, x = 0, y = 0, z = 0) => { const n = new TransformNode(name, scene); n.parent = parent; n.position.set(x, y, z); return n; };

function palette(scene) {
  let cache = caches.get(scene);
  if (!cache) {
    cache = { refs: 0, materials: new Map(), disposed: false };
    caches.set(scene, cache);
    scene.onDisposeObservable.addOnce(() => { cache.disposed = true; cache.materials.clear(); caches.delete(scene); });
  }
  cache.refs++;
  let released = false;
  return {
    material(hex) {
      if (!cache.materials.has(hex)) {
        const material = new StandardMaterial(`piper-painted-${hex.slice(1)}`, scene);
        material.diffuseColor = Color3.FromHexString(hex);
        material.emissiveColor = Color3.FromHexString(hex);
        material.specularColor = Color3.Black(); material.disableLighting = true;
        material.backFaceCulling = false;
        material.metadata = { surface: 'flat', paletteColor: hex, illustratedPilot: true, atlasUrl: null };
        cache.materials.set(hex, material);
      }
      return cache.materials.get(hex);
    },
    release() {
      if (released) return; released = true; cache.refs--;
      if (cache.refs || cache.disposed) return;
      cache.disposed = true;
      for (const material of cache.materials.values()) material.dispose();
      cache.materials.clear(); caches.delete(scene);
    },
  };
}

function geometry(scene, name, positions, indices, uvs) {
  const data = new VertexData(); data.positions = positions; data.indices = indices; data.uvs = uvs;
  data.normals = []; VertexData.ComputeNormals(positions, indices, data.normals);
  const mesh = new Mesh(name, scene); data.applyToMesh(mesh); return mesh;
}

// Ring lofts make a genuinely curved silhouette and a smooth tapered cranium.
// Each ring is [height, halfWidth, halfDepth, optionalDepthOffset].
function loft(scene, name, rings, segments = 28, start = 0, arc = Math.PI * 2) {
  const positions = [], indices = [], uvs = [];
  rings.forEach(([y, rx, rz, cz = 0], row) => {
    for (let col = 0; col <= segments; col++) {
      const theta = start + arc * col / segments;
      positions.push(Math.sin(theta) * rx, y, cz + Math.cos(theta) * rz);
      uvs.push(col / segments, row / (rings.length - 1));
      if (row < rings.length - 1 && col < segments) {
        const a = row * (segments + 1) + col, b = a + segments + 1;
        indices.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
  });
  if (Math.abs(arc - Math.PI * 2) < 0.001) {
    for (const [ring, reverse] of [[0, false], [rings.length - 1, true]]) {
      const center = positions.length / 3, [y, , , cz = 0] = rings[ring];
      positions.push(0, y, cz); uvs.push(0.5, 0.5);
      for (let col = 0; col < segments; col++) {
        const a = ring * (segments + 1) + col;
        indices.push(center, reverse ? a + 1 : a, reverse ? a : a + 1);
      }
    }
  }
  return geometry(scene, name, positions, indices, uvs);
}

// Ear clipping supports the asymmetric smile and coat lapels without crossing
// triangles. Facial ink is a thin curved painted patch, never a sphere or tube.
function triangles(points) {
  const area = points.reduce((sum, p, i) => { const q = points[(i + 1) % points.length]; return sum + p[0] * q[1] - q[0] * p[1]; }, 0);
  const remaining = Array.from(points.keys()); if (area > 0) remaining.reverse();
  const result = [];
  const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  for (let limit = points.length * points.length; remaining.length > 2 && limit > 0; limit--) {
    let found = false;
    for (let i = 0; i < remaining.length; i++) {
      const a = remaining[(i + remaining.length - 1) % remaining.length], b = remaining[i], c = remaining[(i + 1) % remaining.length];
      if (cross(points[a], points[b], points[c]) >= -0.0000001) continue;
      if (remaining.some(k => k !== a && k !== b && k !== c && cross(points[a], points[b], points[k]) <= 0 && cross(points[b], points[c], points[k]) <= 0 && cross(points[c], points[a], points[k]) <= 0)) continue;
      result.push(a, b, c); remaining.splice(i, 1); found = true; break;
    }
    if (!found) break;
  }
  return result;
}

const HEAD = [[-0.285,0.035,0.045,0.015],[-0.255,0.125,0.105,0.015],[-0.19,0.19,0.15,0.01],[-0.07,0.235,0.18,0],[0.07,0.242,0.185,-0.005],[0.19,0.22,0.17,-0.012],[0.265,0.14,0.115,-0.02],[0.295,0.02,0.02,-0.02]];
function frontSurface(rings, x, y) {
  let low = rings[0], high = rings[rings.length - 1];
  for (let i = 0; i < rings.length - 1; i++) if (y >= rings[i][0] && y <= rings[i + 1][0]) { low = rings[i]; high = rings[i + 1]; break; }
  const t = clamp((y - low[0]) / Math.max(0.0001, high[0] - low[0]), 0, 1);
  const rx = low[1] + (high[1] - low[1]) * t, rz = low[2] + (high[2] - low[2]) * t;
  const center = (low[3] || 0) + ((high[3] || 0) - (low[3] || 0)) * t;
  return center + rz * Math.sqrt(Math.max(0.025, 1 - (x / Math.max(0.01, rx)) ** 2));
}

function painter(scene, shared, prefix) {
  const groups = new Map(); let count = 0;
  const add = (owner, color, mesh, outline = true, role = 'costume') => {
    mesh.material = shared.material(color);
    const key = `${owner.uniqueId}:${color}:${outline}:${role}`;
    if (!groups.has(key)) groups.set(key, { owner, outline, role, parts: [] });
    groups.get(key).parts.push(mesh); return mesh;
  };
  const patch = (owner, color, points, surface, offset = 0.006, role = 'paint') => {
    const positions = points.flatMap(([x, y]) => [x, y, surface(x, y) + offset]);
    return add(owner, color, geometry(scene, `${prefix}-paint-${++count}`, positions, triangles(points), points.flatMap(([x, y]) => [x + 0.5, y + 0.5])), false, role);
  };
  return {
    add, patch,
    loft: (owner, color, rings, segments, start, arc, outline = true, role) => add(owner, color, loft(scene, `${prefix}-curve-${++count}`, rings, segments, start, arc), outline, role),
    oval: (owner, color, x, y, rx, ry, surface, offset = 0.007, role) => patch(owner, color, Array.from({ length: 20 }, (_, i) => [x + Math.cos(i * Math.PI / 10) * rx, y + Math.sin(i * Math.PI / 10) * ry]), surface, offset, role),
    stroke(owner, points, width, surface, color = C.ink, offset = 0.009, role = 'ink') {
      const positions = [], indices = [], uvs = [];
      points.forEach(([x, y], index) => {
        const a = points[Math.max(0, index - 1)], b = points[Math.min(points.length - 1, index + 1)];
        const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / length * width / 2, ny = (b[0] - a[0]) / length * width / 2;
        for (const sign of [-1, 1]) { const px = x + nx * sign, py = y + ny * sign; positions.push(px, py, surface(px, py) + offset); uvs.push(index / Math.max(1, points.length - 1), sign < 0 ? 0 : 1); }
        if (index) { const n = index * 2; indices.push(n - 2, n - 1, n, n - 1, n + 1, n); }
      });
      return add(owner, color, geometry(scene, `${prefix}-ink-${++count}`, positions, indices, uvs), false, role);
    },
    finish() {
      const meshes = [];
      for (const { owner, outline, role, parts } of groups.values()) {
        const mesh = parts.length === 1 ? parts[0] : Mesh.MergeMeshes(parts, true, true);
        mesh.parent = owner; mesh.isPickable = false; mesh.receiveShadows = false;
        mesh.renderOutline = outline; mesh.outlineColor = Color3.FromHexString(C.ink); mesh.outlineWidth = 0.007;
        mesh.metadata = { surface: 'flat', solidCharacterGeometry: true, illustratedPilot: true, role, artPass: 5 };
        meshes.push(mesh);
      }
      return meshes;
    },
  };
}

function drawFace(p, head) {
  const face = (x, y) => frontSurface(HEAD, x, y);
  p.loft(head, C.skin, HEAD, 36, undefined, undefined, true, 'head-volume');
  p.patch(head, C.skinShade, [[0.18,0.17],[0.221,0.10],[0.232,-0.04],[0.20,-0.17],[0.13,-0.24],[0.105,-0.20],[0.17,-0.07]], face, 0.003, 'painted-shadow');
  for (const [x, y] of [[-0.095,0.065],[0.095,0.052]]) p.oval(head, C.ink, x, y, 0.019, 0.047, face, 0.007, 'facial-ink');
  p.stroke(head, [[-0.14,0.147],[-0.115,0.163],[-0.08,0.166],[-0.055,0.153]], 0.010, face, C.ink, 0.009, 'facial-ink');
  p.stroke(head, [[0.055,0.15],[0.08,0.16],[0.11,0.149],[0.133,0.132]], 0.010, face, C.ink, 0.009, 'facial-ink');
  p.stroke(head, [[0.007,0.037],[0.033,-0.018],[0.023,-0.038],[0.002,-0.034]], 0.007, face, C.ink, 0.010, 'facial-ink');
  p.patch(head, C.ink, [[-0.095,-0.118],[-0.04,-0.133],[0.018,-0.13],[0.10,-0.105],[0.08,-0.147],[0.035,-0.168],[-0.018,-0.163],[-0.065,-0.142]], face, 0.009, 'facial-ink');
  p.patch(head, C.lip, [[-0.082,-0.128],[-0.026,-0.143],[0.022,-0.139],[0.085,-0.119],[0.061,-0.151],[0.022,-0.163],[-0.019,-0.157],[-0.055,-0.141]], face, 0.013, 'facial-ink');
  p.stroke(head, [[-0.105,-0.105],[-0.096,-0.12],[-0.097,-0.133]], 0.006, face, C.ink, 0.010, 'facial-ink');
}

function drawHairAndCap(p, head) {
  p.loft(head, C.hair, [[-0.31,0.16,0.12,-0.06],[-0.27,0.255,0.17,-0.045],[-0.10,0.28,0.205,-0.035],[0.13,0.28,0.215,-0.035],[0.27,0.22,0.18,-0.04],[0.31,0.11,0.09,-0.04]], 32, 0.76, Math.PI * 2 - 1.52, true, 'hair');
  const face = (x, y) => frontSurface(HEAD, x, y);
  p.patch(head, C.hair, [[-0.218,0.17],[-0.18,0.25],[-0.07,0.281],[0.10,0.27],[0.205,0.20],[0.17,0.17],[0.09,0.19],[-0.02,0.16],[-0.12,0.20]], face, 0.012, 'hair');
  p.loft(head, C.cap, [[0.255,0.285,0.22,-0.025],[0.28,0.3,0.23,-0.025],[0.335,0.29,0.22,-0.035],[0.39,0.21,0.17,-0.045],[0.405,0.025,0.025,-0.05]], 36, undefined, undefined, true, 'cap');
  const brimPositions = [], brimIndices = [], brimUVs = [];
  for (let i = 0; i <= 24; i++) {
    const x = (i / 24 - 0.5) * 0.59, front = 0.20 + 0.13 * (1 - (x / 0.30) ** 2), y = 0.258 - x * 0.07;
    for (const [dy, z] of [[0,0.13],[0,front],[-0.024,0.13],[-0.024,front]]) { brimPositions.push(x, y + dy, z); brimUVs.push(i / 24, z); }
    if (i) { const a = (i - 1) * 4, b = i * 4; brimIndices.push(a,b,a+1,b,b+1,a+1,a+1,b+1,a+3,b+1,b+3,a+3,a+2,a+3,b+2,a+3,b+3,b+2); }
  }
  p.add(head, C.capShade, geometry(head.getScene(), 'piper-curved-cap-brim', brimPositions, brimIndices, brimUVs), true, 'cap');
}

const COAT = [[0.64,0.30,0.15,0],[0.76,0.295,0.15,0],[0.91,0.26,0.145,0],[1.03,0.215,0.125,0],[1.23,0.26,0.14,0],[1.44,0.295,0.135,0],[1.51,0.25,0.115,0],[1.59,0.105,0.085,0]];
function drawBody(p, torso) {
  p.loft(torso, C.coat, COAT, 32);
  p.loft(torso, C.coatShade, COAT.map(([y,x,z,c]) => [y,x+0.002,z+0.002,c]), 18, Math.PI * 0.52, Math.PI * 0.96, false, 'painted-shadow');
  const coat = (x, y) => frontSurface(COAT, x, y);
  p.patch(torso, C.scarf, [[-0.105,1.585],[-0.145,1.46],[-0.07,1.32],[-0.035,1.03],[0.072,1.03],[0.125,1.34],[0.12,1.49],[0.09,1.585]], coat, 0.008);
  p.patch(torso, C.scarfShade, [[-0.075,1.57],[-0.018,1.46],[0.004,1.31],[-0.015,1.075],[0.043,1.055],[0.071,1.34],[0.037,1.49]], coat, 0.011);
  for (const side of [-1,1]) {
    const shape = [[0.09,1.57],[0.205,1.465],[0.13,1.385],[0.17,1.29],[0.07,1.13],[0.09,1.40]];
    p.patch(torso, C.lapel, shape.map(([x,y]) => [side*x,y]), coat, 0.013);
    p.stroke(torso, [[side*0.11,1.54],[side*0.19,1.465],[side*0.12,1.39],[side*0.155,1.30],[side*0.075,1.16]], 0.009, coat, C.ink, 0.016);
    p.stroke(torso, [[side*0.15,0.88],[side*0.245,0.86]], 0.009, coat);
  }
  p.loft(torso, C.belt, [[0.986,0.222,0.135,0],[1.054,0.225,0.137,0]], 28);
  p.patch(torso, C.ink, [[-0.045,1.055],[0.045,1.055],[0.045,0.985],[-0.045,0.985]], () => 0.142, 0.001);
  p.patch(torso, C.scarf, [[-0.034,1.046],[0.034,1.046],[0.034,0.995],[-0.034,0.995]], () => 0.145, 0.001);
  p.patch(torso, C.belt, [[-0.021,1.035],[0.021,1.035],[0.021,1.005],[-0.021,1.005]], () => 0.148, 0.001);
  p.stroke(torso, [[0.018,0.982],[0.01,0.83],[-0.015,0.653]], 0.010, coat);
}

function drawGun(scene, p, grip) {
  const receiver = CreateBox('piper-pistol-receiver', { width: 0.065, height: 0.09, depth: 0.205 }, scene); receiver.position.set(0,0.045,0.075); p.add(grip,C.metal,receiver);
  const handle = CreateBox('piper-pistol-grip', { width: 0.052, height: 0.13, depth: 0.07 }, scene); handle.position.set(0,-0.045,0.02); handle.rotation.x = -0.18; p.add(grip,C.belt,handle);
  const barrel = CreateCylinder('piper-pistol-barrel', { height: 0.13, diameter: 0.043, tessellation: 12 }, scene); barrel.rotation.x = Math.PI/2; barrel.position.set(0,0.058,0.23); p.add(grip,C.metalShade,barrel);
  const muzzle = CreateCylinder('piper-pistol-muzzle', { height: 0.007, diameter: 0.026, tessellation: 12 }, scene); muzzle.rotation.x = Math.PI/2; muzzle.position.set(0,0.058,0.298); p.add(grip,C.ink,muzzle,false,'ink');
}

export function createIllustratedPiper(scene, { uid, stars = 1, side = 'blue' } = {}) {
  const shared = palette(scene), name = `illustrated-piper-${uid || ++sequence}`, root = node(scene,null,name), visual = node(scene,root,`${name}-visual`);
  root.scaling.setAll(1 + (clamp(Number(stars)||1,1,3)-1)*0.035);
  root.metadata = { unitId: 'piper', uid, side, procedural: true, illustratedPilot: true, artStyle: 'Illustrated 3D Piper pilot' };
  const p = painter(scene,shared,name), torso = node(scene,visual,'piper-torso'), head = node(scene,visual,'piper-head',0,1.94,0), legs = [], arms = [], elbows = [];
  drawBody(p,torso); drawFace(p,head); drawHairAndCap(p,head);
  p.loft(torso,C.skin,[[1.53,0.075,0.065],[1.70,0.072,0.06]],20);
  for (const sideSign of [-1,1]) {
    const hip = node(scene,visual,`piper-hip-${sideSign}`,sideSign*0.125,0.79,0);
    p.loft(hip,C.pants,[[-0.61,0.065,0.065],[-0.38,0.074,0.074],[-0.10,0.087,0.082],[0.035,0.095,0.08]],20);
    p.loft(hip,C.boot,[[-0.76,0.085,0.15,0.06],[-0.71,0.095,0.155,0.065],[-0.64,0.083,0.11,0.025],[-0.42,0.075,0.075]],20);
    p.loft(hip,C.ink,[[-0.785,0.088,0.152,0.06],[-0.755,0.09,0.154,0.06]],20);
    const shoulder = node(scene,visual,`piper-shoulder-${sideSign}`,sideSign*0.285,1.46,0);
    p.loft(shoulder,C.coat,[[-0.33,0.077,0.075],[-0.19,0.09,0.085],[-0.04,0.112,0.10],[0.05,0.095,0.085]],24);
    const elbow = node(scene,shoulder,`piper-elbow-${sideSign}`,0,-0.32,0);
    p.loft(elbow,C.coat,[[-0.28,0.065,0.067],[-0.15,0.074,0.073],[0.02,0.077,0.075]],24);
    p.loft(elbow,C.scarf,[[-0.28,0.072,0.071],[-0.23,0.073,0.073]],20);
    p.loft(elbow,C.skin,[[-0.43,0.025,0.025],[-0.40,0.058,0.038],[-0.33,0.066,0.042],[-0.28,0.045,0.038]],20,undefined,undefined,true,'hand');
    const thumb = p.loft(elbow,C.skin,[[-0.37,0.024,0.024],[-0.33,0.032,0.028],[-0.29,0.015,0.017]],16,undefined,undefined,true,'hand'); thumb.position.set(sideSign*0.052,0,0.026);
    legs.push(hip); arms.push(shoulder); elbows.push(elbow);
  }
  const weaponNode = node(scene,elbows[1],'piper-weapon',0,-0.35,0.04); drawGun(scene,p,weaponNode);
  const meshes = p.finish(), rig = { kind: 'human', torso, head, legs, arms, elbows, weaponNode };
  let disposed = false;
  const animate = ({ time = 0, action = 'idle', speed = 1, alive = true, attackProgress, presentationSpeed = 1, hitAge } = {}) => {
    if (disposed) return;
    const t = Number.isFinite(time) ? time : 0;
    const pace = (Number.isFinite(speed) ? clamp(speed,0.1,4) : 1) * (Number.isFinite(presentationSpeed) ? clamp(presentationSpeed,0.25,4) : 1);
    const walk = Math.sin(t*6*pace);
    visual.position.set(0,Math.sin(t*2*pace)*0.005,0); visual.rotation.set(0,0,0); head.rotation.set(0,Math.sin(t*1.4*pace)*0.025,-0.025);
    legs.forEach(leg => leg.rotation.set(0,0,0)); arms[0].rotation.set(0.04,0,0.06); arms[1].rotation.set(-0.32,0,-0.09);
    elbows[0].rotation.set(-0.12,0,0); elbows[1].rotation.set(-1.04,0,0);
    let aim = false;
    if (!alive || ['dead','death'].includes(action)) { visual.rotation.z = -1.46; visual.position.set(0.30,0.12,0); head.rotation.z = -0.12; }
    else if (['victory','win','celebrate'].includes(action)) {
      const cheer = Math.sin(t*5*pace);
      arms[0].rotation.set(-1.55 - cheer*0.05,0,0.2); arms[1].rotation.set(-1.6 - cheer*0.04,0,-0.18);
      visual.position.y = 0.04 + Math.abs(cheer)*0.025; head.rotation.x = 0.06;
    } else if (['walk','move','moving','run'].includes(action)) {
      legs.forEach((leg,i) => { leg.rotation.x = walk*(i ? -0.38 : 0.38); });
      arms[0].rotation.x = -walk*0.25; visual.position.y = Math.abs(walk)*0.025;
    } else if (['attack','windup'].includes(action)) {
      const progress = Number.isFinite(attackProgress) ? clamp(attackProgress,0,1) : 0.6;
      arms[1].rotation.x = -0.94; elbows[1].rotation.x = -0.56; arms[0].rotation.x = -0.50; elbows[0].rotation.x = -0.70;
      head.rotation.y = -0.035; visual.position.z = action === 'attack' ? -0.025 : progress*0.012; aim = true;
    } else if (['cast','casting','ability','revive'].includes(action)) {
      arms[0].rotation.set(-1.12,0,0.16); elbows[0].rotation.x = -0.40; head.rotation.z = 0.025;
    } else if (['stun','stunned'].includes(action)) { head.rotation.z = Math.sin(t*12*pace)*0.10; visual.rotation.z = Math.sin(t*6*pace)*0.025; }
    else if (action === 'dodge') { visual.rotation.z = 0.12; visual.position.x = 0.06; }
    else if (action === 'hit' || Number.isFinite(hitAge) && hitAge < .35) {
      const kick = Math.exp(-Math.max(0, Number.isFinite(hitAge) ? hitAge : 0) * 14);
      visual.rotation.x = -0.06 * kick; head.rotation.x = -0.06 * kick;
    }
    weaponNode.rotation.set((aim ? 0 : -Math.PI/2) - arms[1].rotation.x - elbows[1].rotation.x,0,0);
  };
  animate();
  return { root, meshes, rig, model: { ...getShelterModel('piper'), characterStyle: 'illustrated-3d', artPass: 5 }, procedural: true, animate,
    setSelected(selected) { if (disposed) return; meshes.forEach(mesh => { if (mesh.renderOutline && mesh.parent !== head) { mesh.outlineColor = Color3.FromHexString(selected ? '#d7b66b' : C.ink); mesh.outlineWidth = selected ? 0.012 : 0.007; } }); },
    dispose() { if (disposed) return; disposed = true; root.dispose(false,false); shared.release(); },
  };
}
