import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData.js';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { CreateCapsule } from '@babylonjs/core/Meshes/Builders/capsuleBuilder.pure.js';
import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import '@babylonjs/core/Rendering/outlineRenderer.js';
import { getShelterModel, SHELTER_ART_DIRECTION } from './modelCatalog.js';
import { acquireCharacterMaterials } from './characterMaterials.js';
import { createIllustratedRosterCharacter } from './illustratedRoster.js';
import { createIllustratedPiper } from './illustratedPiper.js';

const DARK = '#30282a';
const CREAM = '#fff0d2';
const METAL = '#8c9590';
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
let nextCharacter = 0;

// A solid beveled extrusion gives faces, clothing, and armor a sculpted contour
// with broad illustrated surfaces. Every face has real depth and regular UVs.
export function createIllustratedProfile(scene, name, contour, depth, bevel = 0.045) {
  // Babylon's left-handed front faces use clockwise contours. Costume pieces
  // arrive in either order; normalize them before rounding and extrusion.
  const area = contour.reduce((sum, point, index) => { const next = contour[(index + 1) % contour.length]; return sum + point[0] * next[1] - next[0] * point[1]; }, 0);
  const ordered = area > 0 ? contour.slice().reverse() : contour;
  const outline = ordered.flatMap((corner, index) => {
    const previous = ordered[(index + ordered.length - 1) % ordered.length], next = ordered[(index + 1) % ordered.length];
    const cut = Math.min(bevel * 1.6, Math.hypot(previous[0] - corner[0], previous[1] - corner[1]) * 0.23, Math.hypot(next[0] - corner[0], next[1] - corner[1]) * 0.23);
    const insetPoint = point => { const length = Math.hypot(point[0] - corner[0], point[1] - corner[1]); return corner.map((value, axis) => value + (point[axis] - value) * cut / Math.max(length, 0.0001)); };
    const entry = insetPoint(previous), exit = insetPoint(next);
    return [entry, corner.map((value, axis) => entry[axis] * 0.25 + value * 0.5 + exit[axis] * 0.25), exit];
  });
  const positions = [], indices = [], normals = [], uvs = [];
  const xs = outline.map(p => p[0]), ys = outline.map(p => p[1]);
  const width = Math.max(...xs) - Math.min(...xs), height = Math.max(...ys) - Math.min(...ys);
  const inset = Math.min(bevel, depth * 0.22, width * 0.12, height * 0.12);
  const rings = [-depth / 2, -depth / 2 + inset, depth / 2 - inset, depth / 2].map((z, index) =>
    outline.map(([x, y]) => [x * (index === 0 || index === 3 ? 1 - inset / width * 2 : 1), y * (index === 0 || index === 3 ? 1 - inset / height * 2 : 1), z]));
  const face = (points, textureCoordinates) => {
    const start = positions.length / 3;
    positions.push(...points.flat()); uvs.push(...textureCoordinates.flat());
    for (let i = 1; i < points.length - 1; i++) indices.push(start, start + i, start + i + 1);
  };
  const faceUv = points => points.map(([x, y]) => [(x - Math.min(...xs)) / Math.max(0.01, width), (y - Math.min(...ys)) / Math.max(0.01, height)]);
  face(rings[0].slice().reverse(), faceUv(rings[0].slice().reverse()));
  face(rings[3], faceUv(rings[3]));
  for (let ring = 0; ring < 3; ring++) for (let i = 0; i < outline.length; i++) {
    const j = (i + 1) % outline.length;
    face([rings[ring][i], rings[ring][j], rings[ring + 1][j], rings[ring + 1][i]], [[0,0], [1,0], [1,1], [0,1]]);
  }
  VertexData.ComputeNormals(positions, indices, normals);
  const data = new VertexData(); data.positions = positions; data.indices = indices; data.normals = normals; data.uvs = uvs;
  const mesh = new Mesh(name, scene); data.applyToMesh(mesh);
  return mesh;
}

const panel = (width, height, cut = 0.12) => [
  [-width * (0.5 - cut), height / 2], [width * (0.5 - cut), height / 2],
  [width / 2, height * (0.5 - cut)], [width / 2, -height * (0.5 - cut)],
  [width * (0.5 - cut), -height / 2], [-width * (0.5 - cut), -height / 2],
  [-width / 2, -height * (0.5 - cut)], [-width / 2, height * (0.5 - cut)],
];

/** Primitives are merged by joint and color, retaining articulated limb pivots. */
function meshBuilder(scene, material, prefix) {
  const groups = new Map();
  const jointShapes = new Map();
  let index = 0;
  const add = (owner, color, mesh, position, scale, rotation, surface = 'flat') => {
    mesh.position.copyFromFloats(...position);
    if (scale) mesh.scaling.copyFromFloats(...scale);
    if (rotation) mesh.rotation.copyFromFloats(...rotation);
    mesh.material = material(color, surface);
    // Parts remain parentless until merging so their baked vertices stay in the
    // joint's local coordinates rather than accidentally baking its world pose.
    const key = `${owner.uniqueId}:${color}:${surface}`;
    if (!groups.has(key)) groups.set(key, { owner, surface, parts: [] });
    groups.get(key).parts.push(mesh);
    return mesh;
  };
  const name = part => `${prefix}-${part}-${++index}`;
  return {
    ball: (owner, color, position, scale, rotation, surface = 'flat') => add(owner, color, MeshBuilder.CreateSphere(name('round'), { diameter: 1, segments: 10 }, scene), position, scale, rotation, surface),
    box: (owner, color, position, scale, rotation, surface = 'flat') => add(owner, color, MeshBuilder.CreateBox(name('block'), { size: 1 }, scene), position, scale, rotation, surface),
    profile: (owner, color, points, depth, position, rotation, surface = 'flat', bevel = 0.045) => add(owner, color, createIllustratedProfile(scene, name('sculpted'), points, depth, bevel), position, null, rotation, surface),
    limb: (owner, color, position, size, rotation, surface = 'cloth') => add(owner, color, CreateCapsule(name('tapered-limb'), { height: 1, radiusTop: 0.26, radiusBottom: 0.22, tessellation: 12, subdivisions: 1, capSubdivisions: 3 }, scene), position, [size[0] / 0.52, size[1], size[2] / 0.52], rotation, surface),
    cylinder: (owner, color, position, height, diameter, rotation, topDiameter = diameter, tessellation = 10, surface = 'flat') => add(owner, color, MeshBuilder.CreateCylinder(name('cylinder'), { height, diameterBottom: diameter, diameterTop: topDiameter, tessellation }, scene), position, null, rotation, surface),
    ring: (owner, color, position, diameter, thickness, rotation) => add(owner, color, MeshBuilder.CreateTorus(name('ring'), { diameter, thickness, tessellation: 12 }, scene), position, null, rotation),
    line: (owner, color, points, radius = 0.012) => add(owner, color, MeshBuilder.CreateTube(name('line'), { path: points.map(point => new Vector3(...point)), radius, tessellation: 6, cap: 3 }, scene), [0, 0, 0]),
    reshape: (owner, x, y, z) => jointShapes.set(owner, Matrix.Scaling(x, y, z)),
    finish: () => {
      const merged = [];
      for (const { owner, surface, parts } of groups.values()) {
        const mesh = parts.length === 1 ? parts[0] : Mesh.MergeMeshes(parts, true, true);
        if (!mesh) continue;
        mesh.name = `${prefix}-${owner.name}-${merged.length}`;
        if (jointShapes.has(owner)) {
          // Bake compact proportions into the solid pieces, leaving animated
          // joint transforms uniform so weapon aiming and seek poses stay exact.
          mesh.bakeCurrentTransformIntoVertices();
          mesh.bakeTransformIntoVertices(jointShapes.get(owner));
        }
        mesh.parent = owner;
        mesh.metadata = { surface, solidCharacterGeometry: true, artPass: 4 };
        mesh.isPickable = false;
        mesh.receiveShadows = false;
        mesh.renderOutline = true;
        mesh.outlineColor = Color3.FromHexString(SHELTER_ART_DIRECTION.outline);
        mesh.outlineWidth = 0.013;
        merged.push(mesh);
      }
      return merged;
    },
  };
}

const node = (scene, parent, name, x = 0, y = 0, z = 0) => {
  const result = new TransformNode(name, scene);
  result.parent = parent;
  result.position.copyFromFloats(x, y, z);
  return result;
};

function face(b, head, model) {
  const skin = model.skin;
  const jaw = model.faceShape === 'square' ? 0.30 : model.faceShape === 'gaunt' ? 0.19 : model.feminine ? 0.20 : 0.25;
  b.profile(head, skin, [[-0.19,0.37],[0.17,0.37],[0.30,0.30],[0.36,0.17],[0.36,-0.09],[jaw,-0.29],[0.11,-0.34],[-0.11,-0.34],[-jaw,-0.29],[-0.36,-0.10],[-0.37,0.14],[-0.30,0.29]], 0.57, [0,0,0],null,'flat',0.08);
  for (const side of [-1, 1]) {
    b.ball(head, skin, [side * 0.363,-0.015,-0.015], [0.13,0.205,0.14]);
    b.ball(head, skin, [side * 0.218,-0.092,0.276], [0.19,0.15,0.046]);
  }
  b.ball(head, skin, [0,-0.035,0.302], [0.105,0.14,0.095]);
  const eyeY = 0.065;
  for (const x of [-0.148, 0.148]) {
    // Shallow black ink ovals reproduce the reference's illustrated expression.
    b.ball(head, DARK, [x, eyeY, 0.297], [0.062,0.125,0.027]);
    const stern = model.expression === 'stern';
    b.profile(head, model.hair, panel(0.177,0.045,0.05), 0.025, [x,0.205,0.290], [0,0,(x < 0 ? -1 : 1) * (stern ? 0.18 : 0.10)]);
  }
  if (model.expression === 'stern') b.line(head,DARK,[[-0.105,-0.174,0.297],[-0.02,-0.158,0.303],[0.09,-0.176,0.297]],0.012);
  else if (model.expression === 'calm') b.line(head,DARK,[[-0.085,-0.166,0.300],[0,-0.185,0.306],[0.085,-0.166,0.300]],0.011);
  else {
    b.profile(head,DARK,[[-0.145,0.045],[0.135,0.035],[0.082,-0.048],[-0.032,-0.065],[-0.115,-0.035]],0.020,[0,-0.172,0.293]);
    b.profile(head,CREAM,[[-0.113,0.018],[0.102,0.012],[0.071,-0.016],[-0.071,-0.022]],0.010,[0,-0.153,0.308]);
  }
  if (model.feminine) for (const x of [-0.148,0.148]) b.line(head,DARK,[[x-0.035,eyeY+0.05,0.301],[x-0.062,eyeY+0.072,0.298]],0.009);
  if (model.beard) {
    b.profile(head,model.hair,[[-0.25,0.05],[0.25,0.05],[0.21,-0.10],[0,-0.15],[-0.21,-0.10]],0.08,[0,-0.255,0.325],null,'hair');
    for (const side of [-1,1]) b.profile(head,model.hair,panel(0.12,0.23,0.20),0.14,[side*0.255,-0.125,0.28],[0,side*0.10,side*-0.10],'hair');
    b.profile(head,model.hair,panel(0.21,0.045,0.10),0.045,[0,-0.105,0.315],null,'hair');
    b.line(head,DARK,[[-0.09,-0.170,0.309],[0,-0.184,0.312],[0.09,-0.170,0.309]],0.012);
  }
  if (model.scar) b.line(head, '#a76553', [[-0.268,0.14,0.288],[-0.228,-0.10,0.288]],0.010);
  if (model.synth) {
    b.line(head,'#626e68',[[0.29,0.23,0.293],[0.30,-0.13,0.293],[0.19,-0.28,0.293]],0.012);
    b.box(head,'#d67e51',[0.27,0.08,0.295],[0.045,0.065,0.017]);
  }
  if (model.glasses === 'sunglasses' || model.mask) {
    for (const x of [-0.15,0.15]) b.profile(head,'#34363a',panel(0.24,0.12),0.035,[x,eyeY+0.015,0.32]);
    b.box(head,'#34363a',[0,eyeY+0.035,0.335],[0.10,0.025,0.027]);
  } else if (model.glasses === 'round' || model.goggles) {
    const y = model.goggles ? 0.25 : eyeY;
    for (const x of [-0.17, 0.17]) {
      b.ring(head,'#6e6353',[x,y,0.318],0.22,0.027,[Math.PI/2,0,0]);
      if (model.goggles) b.ball(head,'#88b9b1',[x,y,0.317],[0.17,0.14,0.017]);
    }
    b.box(head,'#6e6353',[0,y+0.012,0.33],[0.12,0.026,0.025]);
  }
}

function hairAndHat(b, head, model) {
  const hair = model.hair;
  if (model.hairStyle !== 'bald') {
    b.profile(head,hair,[[-0.38,-0.07],[-0.40,0.05],[-0.32,0.14],[-0.16,0.20],[0.05,0.21],[0.22,0.17],[0.35,0.10],[0.39,0],[0.33,-0.08]],0.61,[0,0.27,-0.035],null,'hair');
    for (const x of [-0.25,-0.06,0.13]) b.profile(head,hair,[[-0.10,0.03],[-0.025,0.105],[0.11,0.07],[0.065,-0.055],[-0.07,-0.055]],0.10,[x,0.29,0.27],[0,0,-0.12],'hair');
    if (['swept','pompadour'].includes(model.hairStyle)) b.profile(head,hair,[[-0.27,-0.04],[-0.20,0.12],[0.08,0.17],[0.27,0.06],[0.17,-0.10],[-0.13,-0.12]],0.42,[-0.05,model.hairStyle==='pompadour'?0.38:0.34,0.06],[0,0,-0.10],'hair');
    if (model.hairStyle === 'mohawk') b.profile(head,hair,panel(0.17,0.24,0.25),0.55,[0,0.43,-0.04],null,'hair');
    if (model.hairStyle === 'bob') {
      b.profile(head,hair,panel(0.77,0.65,0.18),0.27,[0,0.01,-0.26],null,'hair');
      for (const x of [-0.35,0.35]) b.profile(head,hair,[[-0.10,0.26],[0.10,0.23],[0.09,-0.19],[-0.03,-0.29],[-0.11,-0.19]],0.43,[x,-0.02,-0.05],[0,0,x<0?-0.07:0.07],'hair');
    }
    if (model.hairStyle === 'pony') {
      b.profile(head,hair,[[-0.10,0.22],[0.12,0.18],[0.15,-0.12],[0.03,-0.27],[-0.12,-0.18]],0.25,[0,0.015,-0.43],[-0.20,0,0],'hair');
      b.box(head,model.accent,[0,0.19,-0.40],[0.17,0.08,0.18]);
    }
  }
  if (model.headwear === 'cap') {
    b.profile(head,model.shirt,[[-0.39,-0.10],[-0.33,0.11],[-0.15,0.19],[0.19,0.17],[0.36,0.07],[0.39,-0.10]],0.64,[0,0.33,-0.03],null,'cloth');
    b.profile(head,model.shirt,panel(0.66,0.055,0.18),0.40,[0,0.25,0.36],[0.05,0,0],'cloth');
    b.box(head, model.accent, [0, 0.39, 0.356], [0.15, 0.12, 0.035]);
  } else if (model.headwear === 'tricorn') {
    b.cylinder(head,'#705136',[0,0.30,0],0.07,1.04,[0,Math.PI/6,0],1.04,3,'leather');
    b.profile(head,'#705136',[[-0.35,-0.11],[-0.22,0.13],[0.09,0.19],[0.31,0.04],[0.35,-0.11]],0.54,[0,0.37,-0.02],null,'leather');
    b.line(head,'#d1b279',[[-0.43,0.33,0.25],[0,0.35,0.51],[0.43,0.33,0.25]],0.019);
  } else if (model.headwear === 'fedora') {
    b.profile(head,model.shirt,panel(0.99,0.065),0.82,[0,0.27,0],null,'cloth');
    b.profile(head,model.shirt,[[-0.34,-0.11],[-0.29,0.15],[-0.10,0.19],[0.10,0.16],[0.29,0.14],[0.35,-0.11]],0.56,[0,0.39,-0.01],null,'cloth');
    b.box(head, DARK, [0, 0.35, 0.28], [0.58, 0.07, 0.045]);
  } else if (model.headwear === 'hood') {
    b.profile(head,model.shirt,panel(0.90,0.91,0.20),0.58,[0,0.08,-0.16],null,'cloth');
    b.profile(head,model.accent,panel(0.67,0.11),0.45,[0,-0.30,0.04],null,'cloth');
  }
  if (model.unitId === 'dima') {
    for (const x of [-0.34, -0.16, 0.16, 0.34]) b.line(head, '#c7bc96', [[x, 0.26, -0.19], [x * 1.1, 0.48, -0.05], [x * 0.55, 0.53, 0.09]], 0.035);
    b.ball(head, '#79968c', [0, 0.32, -0.02], [0.45, 0.18, 0.39]);
  }
}

function weapon(b, owner, type, model) {
  const gun = ['rifle', 'musket', 'energy', 'minigun', 'smg', 'pistol'].includes(type);
  if (gun) {
    const long = ['rifle', 'musket', 'minigun'].includes(type);
    const length = long ? 0.82 : type === 'pistol' ? 0.34 : 0.53;
    b.profile(owner,'#4c5557',panel(type==='minigun'?0.29:0.19,type==='minigun'?0.23:0.18),type==='pistol'?0.28:0.40,[0,0.03,type==='pistol'?0.10:0.20],null,'steel');
    b.profile(owner,'#594335',panel(0.11,0.23),0.14,[0,-0.12,0.04],[-0.20,0,0],'leather');
    b.cylinder(owner,METAL,[0,0.04,length*0.77],length*0.52,type==='minigun'?0.12:0.065,[Math.PI/2,0,0],undefined,10,'steel');
    b.cylinder(owner,'#4c5557',[0,0.04,length*1.06],0.09,type==='pistol'?0.09:0.11,[Math.PI/2,0,0],undefined,8,'steel');
    b.cylinder(owner,DARK,[0,0.04,length*1.12],0.012,0.045,[Math.PI/2,0,0],undefined,8);
    if (['rifle','musket','smg'].includes(type)) {
      b.profile(owner,'#775236',[[-0.17,0.08],[0.10,0.11],[0.17,-0.07],[-0.15,-0.12]],0.14,[0,-0.02,-0.15],[0,Math.PI/2,0],'leather');
      b.profile(owner,'#775236',panel(0.14,0.12),0.25,[0,-0.02,0.43],null,'leather');
    }
    b.box(owner,DARK,[0,0.115,0.22],[0.12,0.018,0.12]);
    if (type === 'minigun') {
      for (let index=0;index<6;index++) {
        const angle=index*Math.PI/3;
        b.cylinder(owner,METAL,[Math.cos(angle)*0.10,0.04+Math.sin(angle)*0.10,0.62],0.55,0.055,[Math.PI/2,0,0],undefined,8,'steel');
      }
      b.ring(owner,'#4c5557',[0,0.04,0.87],0.30,0.045,[Math.PI/2,0,0]);
      b.cylinder(owner,'#ab8d57',[0,-0.13,0.23],0.23,0.29,[Math.PI/2,0,0],undefined,10,'steel');
    }
    if (type === 'energy') {
      b.profile(owner,'#69a9a3',panel(0.15,0.14),0.28,[0,0.08,0.26],null,'paintedmetal');
      for (const z of [0.17,0.25,0.33]) b.box(owner,'#d7bd6c',[0.09,0.08,z],[0.025,0.10,0.035]);
      b.cylinder(owner,'#d7bd6c',[0,0.04,length*1.16],0.08,0.11,[Math.PI/2,0,0]);
    }
    if (['rifle','musket'].includes(type)) b.cylinder(owner,DARK,[0,0.17,0.27],0.25,0.078,[Math.PI/2,0,0]);
  } else if (type === 'medical') {
    b.box(owner, '#d6d4bd', [0, 0, 0.10], [0.25, 0.25, 0.20]);
    b.box(owner, '#b45b4b', [0, 0, 0.208], [0.15, 0.05, 0.015]);
    b.box(owner, '#b45b4b', [0, 0, 0.208], [0.05, 0.15, 0.015]);
  } else if (type === 'radiation') {
    b.cylinder(owner, '#7b7354', [0, 0.10, 0.05], 0.40, 0.09);
    b.ball(owner, '#afd175', [0, 0.35, 0.05], [0.23, 0.24, 0.21]);
    b.ring(owner, '#c8b66b', [0, 0.35, 0.05], 0.31, 0.035, [Math.PI / 2, 0, 0]);
  } else if (type === 'microphone') {
    b.cylinder(owner, METAL, [0, 0.11, 0.05], 0.30, 0.07);
    b.ball(owner, '#4a4b49', [0, 0.29, 0.05], [0.17, 0.19, 0.17]);
  } else if (type !== 'fist') {
    b.cylinder(owner,type==='bat'||type==='club'?'#8b6642':'#737d78',[0,0.19,0.04],type==='club'?0.75:0.58,type==='club'?0.16:0.07,null,type==='bat'?0.14:undefined,10,type==='bat'||type==='club'?'leather':'steel');
    if (type==='knife') b.profile(owner,'#bec2b2',[[-0.055,-0.14],[0.055,-0.13],[0.045,0.08],[-0.025,0.25]],0.035,[0,0.43,0.04],[0,0,-0.12],'steel');
    if (type === 'wrench') {
      b.box(owner, METAL, [-0.07, 0.50, 0.04], [0.07, 0.18, 0.10]);
      b.box(owner, METAL, [0.07, 0.50, 0.04], [0.07, 0.18, 0.10]);
      b.box(owner, METAL, [0, 0.43, 0.04], [0.21, 0.07, 0.10]);
    }
    if (type === 'hammer') b.box(owner, '#969b8c', [0, 0.52, 0.04], [0.45, 0.25, 0.24]);
  }
}

function human(scene, visual, model, b) {
  const armor = model.body === 'armor';
  const mutant = model.body === 'mutant';
  const broad = armor ? 1.26 : mutant ? 1.17 : model.feminine ? 0.94 : 1;
  const torso = node(scene, visual, 'torso');
  const shirtSurface = armor ? 'steel' : 'cloth';
  b.profile(torso,model.shirt,[[-0.22*broad,0.40],[0.22*broad,0.40],[0.33*broad,0.25],[0.26*broad,-0.39],[-0.26*broad,-0.39],[-0.33*broad,0.25]],armor?0.49:0.38,[0,1.13,0],null,shirtSurface);
  b.profile(torso,model.pants,panel(0.55*broad,0.24),0.35,[0,0.76,0],null,'cloth');
  b.box(torso,'#5d4935',[0,0.87,0.015],[0.59*broad,0.09,0.39],null,'leather');
  b.profile(torso,model.accent,panel(0.13,0.11),0.05,[0,0.87,0.221]);
  b.profile(torso,'#5d4935',panel(0.16,0.18),0.11,[-0.23*broad,0.82,0.21],null,'leather');
  b.cylinder(torso,model.skin,[0,1.59,0],0.20,0.21);
  const collarColor = model.body === 'vault' ? model.accent : model.body === 'medical' ? model.shirt : model.accent;
  if (!armor) for (const x of [-0.10,0.10]) b.profile(torso,collarColor,[[-0.09,0.07],[0.09,0.07],[0.06,-0.10],[-0.08,-0.04]],0.06,[x,1.50,0.18],[0,0,x<0?-0.25:0.25],'cloth');
  if (['coat', 'medical', 'robe', 'dress'].includes(model.body)) {
    const skirt = model.body === 'dress' || model.body === 'robe';
    if (skirt) b.profile(torso,model.shirt,[[-0.25,0.21],[0.25,0.21],[0.39,-0.28],[-0.39,-0.28]],0.38,[0,0.73,-0.02],null,'cloth');
    else for (const side of [-1,1]) b.profile(torso,model.shirt,[[-0.16,0.24],[0.14,0.22],[0.20,-0.26],[-0.19,-0.22]],0.11,[side*0.17,0.73,0.14],[0,0,side*0.06],'cloth');
    for (const x of [-0.13,0.13]) b.profile(torso,model.accent,[[-0.07,0.20],[0.07,0.18],[0.05,-0.13],[-0.05,-0.23]],0.045,[x,1.28,0.216],[0,0,x<0?-0.22:0.22],'cloth');
    for (const y of [1.24,1.08,0.74,0.58]) b.ball(torso,model.accent,[0,y,0.223],[0.045,0.045,0.021]);
    if (model.body === 'medical') for (const x of [-0.18,0.18]) b.profile(torso,model.accent,panel(0.15,0.13),0.025,[x,0.97,0.214],null,'cloth');
  } else if (model.body === 'vault' || model.faction === 'vault-dweller') {
    b.box(torso,model.accent,[0,1.18,0.211],[0.075,0.62,0.025],null,'cloth');
    for (const x of [-0.20,0.20]) b.line(torso,DARK,[[x,1.42,0.198],[x*0.83,0.97,0.198]],0.008);
  } else if (model.body === 'overalls') {
    for (const x of [-0.17,0.17]) b.box(torso,model.accent,[x,1.32,0.205],[0.065,0.43,0.03],null,'cloth');
    b.profile(torso,model.pants,panel(0.34,0.33),0.035,[0,1.17,0.212],null,'cloth');
    b.line(torso,DARK,[[-0.10,1.20,0.239],[-0.10,1.10,0.239],[0.10,1.10,0.239],[0.10,1.20,0.239]],0.008);
  } else if (model.body === 'vest') {
    for (const side of [-1,1]) b.profile(torso,'#594632',[[-0.11,0.29],[0.11,0.23],[0.10,-0.25],[-0.11,-0.28]],0.07,[side*0.19,1.22,0.193],[0,0,side*0.03],'leather');
  }
  if (model.faction === 'minutemen' || model.body === 'coat' && model.weapon === 'rifle') {
    b.profile(torso,'#73543a',panel(0.09,0.76),0.042,[0.02,1.20,0.254],[0,0,-0.53],'leather');
    b.profile(torso,model.accent,panel(0.14,0.11),0.055,[-0.05,1.32,0.280],[0,0,-0.53]);
    for (const x of [-0.15,-0.05,0.05]) b.cylinder(torso,model.accent,[x,0.85,0.268],0.17,0.045,null,0.045,8,'steel');
  }
  if (armor) {
    b.profile(torso,'#a7aca0',[[-0.30,0.24],[0.30,0.24],[0.35,0.08],[0.25,-0.23],[-0.25,-0.23],[-0.35,0.08]],0.21,[0,1.22,0.205],null,'steel');
    b.profile(torso,model.accent,panel(0.23,0.10),0.035,[0,1.20,0.326]);
    for (const y of [1.26,1.19]) b.box(torso,DARK,[0,y,0.347],[0.16,0.018,0.018]);
    b.cylinder(torso,'#515f5c',[0,1.57,0],0.10,0.52,null,0.52,10,'steel');
    b.profile(torso,'#626e68',panel(0.51,0.58),0.24,[0,1.25,-0.31],null,'steel');
    for (const y of [1.11,1.21,1.31,1.41]) b.box(torso,DARK,[0,y,-0.439],[0.27,0.025,0.018]);
    for (const x of [-0.20,0.20]) b.cylinder(torso,model.accent,[x,0.88,0.24],0.08,0.12,[Math.PI/2,0,0],0.12,8,'steel');
  }
  if (model.fur) {
    for (const x of [-0.19,-0.07,0.07,0.19]) b.profile(torso,'#c3b595',panel(0.17,0.15,0.23),0.15,[x,1.49,0.16],[0,0,x<0?-0.15:0.15],'fur');
  }
  if (model.badge === 'cross') {
    b.box(torso,'#b5534b',[-0.19,1.30,0.249],[0.12,0.035,0.02]);
    b.box(torso,'#b5534b',[-0.19,1.30,0.249],[0.035,0.12,0.02]);
  }
  if (model.badge === 'atom') for (const angle of [0,Math.PI/3,-Math.PI/3]) b.ring(torso,'#d5bd5c',[0,1.20,0.239],0.22,0.023,[Math.PI/2,angle,0]);
  const proportions = SHELTER_ART_DIRECTION.humanProportions;
  const head = node(scene,visual,'head',0,proportions.headCenterY,0);
  head.scaling.copyFromFloats(...proportions.headScale);
  face(b, head, model); hairAndHat(b, head, model);
  const legs = [], arms = [], elbows = [];
  for (const side of [-1, 1]) {
    const hip = node(scene,visual,`hip-${side}`,side*0.17*broad,0.77,0);
    if (armor) b.profile(hip,model.pants,[[-0.14,0.04],[0.14,0.04],[0.12,-0.43],[-0.12,-0.43]],0.29,[0,-0.02,0],null,'cloth');
    else b.limb(hip,model.pants,[0,-0.225,0],[0.29,0.54,0.30]);
    if (armor) {
      b.profile(hip,model.boots,panel(0.34,0.34),0.33,[0,-0.48,0.03],null,'steel');
      b.profile(hip,model.boots,panel(0.37,0.19),0.49,[0,-0.60,0.12],null,'steel');
    } else {
      b.limb(hip,model.boots,[0,-0.48,0.03],[0.30,0.33,0.35],null,'leather');
      b.ball(hip,model.boots,[0,-0.61,0.12],[0.34,0.22,0.49],null,'leather');
    }
    b.profile(hip,DARK,panel(armor?0.38:0.31,0.075,0.08),0.50,[0,-0.69,0.12],null,'rubber');
    b.box(hip,model.accent,[0,-0.39,0.207],[armor?0.22:0.23,0.05,0.025],null,armor?'steel':'leather');
    if (armor) {
      b.profile(hip,'#9aa297',panel(0.28,0.28,0.20),0.12,[0,-0.28,0.17],null,'steel');
      b.profile(hip,'#9aa297',[[-0.12,0.16],[0.12,0.16],[0.16,-0.12],[-0.16,-0.12]],0.08,[0,-0.47,0.23],null,'steel');
    } else b.profile(hip,model.shirt,panel(0.11,0.17),0.045,[side*0.13,-0.18,0.08],[0,side*0.65,0],'cloth');
    legs.push(hip);
    const shoulder = node(scene,visual,`shoulder-${side}`,side*0.35*broad,1.45,0);
    if (armor) b.profile(shoulder,model.shirt,[[-0.10,0.08],[0.11,0.08],[0.14,-0.31],[-0.12,-0.34]],0.35,[side*0.025,-0.06,0],[0,0,side*0.09],shirtSurface);
    else b.limb(shoulder,model.shirt,[side*0.025,-0.13,0],[0.27,0.46,0.28],[0,0,side*0.09]);
    if (armor) {
      b.ball(shoulder,'#929d94',[side*0.025,0.01,0],[0.54,0.44,0.49],null,'steel');
      b.cylinder(shoulder,model.accent,[side*0.09,0.03,0.255],0.045,0.17,[Math.PI/2,0,0],0.17,10,'steel');
      b.cylinder(shoulder,DARK,[side*0.09,0.03,0.285],0.018,0.075,[Math.PI/2,0,0]);
    }
    const elbow = node(scene,shoulder,`elbow-${side}`,0,-0.37,0);
    if (armor) {
      b.profile(elbow,model.shirt,panel(0.28,0.28),0.31,[0,-0.11,0],null,'steel');
      b.profile(elbow,'#8f9a8f',panel(0.28,0.24,0.22),0.26,[0,-0.28,0.035],null,'steel');
    } else {
      b.limb(elbow,model.skin,[0,-0.11,0],[0.20,0.31,0.21],null,'flat');
      b.ball(elbow,model.skin,[0,-0.28,0.045],[0.25,0.26,0.26]);
      b.ball(elbow,model.skin,[side*0.105,-0.25,0.13],[0.105,0.145,0.12]);
    }
    if (armor) for (const y of [-0.06,-0.14,-0.22]) b.box(elbow,DARK,[0,y,0.165],[0.23,0.014,0.018]);
    else b.profile(elbow,model.accent,panel(0.22,0.08),0.23,[0,-0.04,0],null,'cloth');
    if (side===-1 && model.faction==='vault-dweller') {
      b.profile(elbow,'#6f8b67',panel(0.25,0.20),0.13,[0,-0.085,0.14],null,'paintedmetal');
      b.profile(elbow,'#344f3c',panel(0.15,0.11),0.015,[0,-0.085,0.212]);
    }
    arms.push(shoulder); elbows.push(elbow);
  }
  const weaponNode=node(scene,elbows[1],'weapon',0,-0.26,0.16);
  weapon(b, weaponNode, model.weapon, model);
  const [bodyWidth, bodyHeight, bodyDepth] = proportions.bodyScale;
  b.reshape(torso, bodyWidth, bodyHeight, bodyDepth);
  for (const hip of legs) {
    hip.position.x *= bodyWidth; hip.position.y *= bodyHeight;
    b.reshape(hip, 1.16, bodyHeight, 1.12);
  }
  for (const shoulder of arms) {
    shoulder.position.x *= bodyWidth; shoulder.position.y *= bodyHeight;
    b.reshape(shoulder, bodyWidth, bodyHeight, bodyDepth);
  }
  for (const elbow of elbows) {
    elbow.position.y *= bodyHeight;
    b.reshape(elbow, 1.16, bodyHeight, 1.12);
  }
  weaponNode.position.y *= bodyHeight;
  weaponNode.position.z *= 1.12;
  return { head, torso, legs, arms, elbows, weaponNode, kind: 'human' };
}

function dog(scene, visual, model, b) {
  const coat = model.shirt, dark = model.accent;
  const surface=model.robot?'steel':'fur';
  b.ball(visual,coat,[0,0.73,0],[0.52,0.56,1.02],null,surface);
  b.ball(visual,dark,[0,0.87,-0.13],[0.48,0.31,0.65],null,surface);
  b.profile(visual,coat,panel(0.44,0.57,0.23),0.35,[0,0.90,0.35],null,surface);
  const head = node(scene, visual, 'dog-head', 0, 1.17, 0.48);
  head.scaling.set(1.12, 1.08, 1.06);
  b.profile(head,coat,[[-0.24,0.27],[0.24,0.27],[0.32,0.08],[0.23,-0.22],[-0.23,-0.22],[-0.32,0.08]],0.52,[0,0,0],null,surface);
  b.profile(head,model.robot?'#b5beb5':'#bc955e',[[-0.14,0.10],[0.14,0.10],[0.19,-0.07],[-0.19,-0.09]],0.40,[0,-0.12,0.28],null,surface);
  b.ball(head, DARK, [0, -0.07, 0.49], [0.17, 0.12, 0.10]);
  for (const x of [-0.22, 0.22]) {
    b.ball(head,model.robot?'#74d5d0':DARK,[x,0.09,0.274],[0.055,0.105,0.022]);
    b.box(head,dark,[x,0.19,0.266],[0.13,0.028,0.026],[0,0,x<0?-0.13:0.13]);
    b.cylinder(head, dark, [x, 0.35, -0.035], 0.42, 0.25, [0, 0, x < 0 ? -0.18 : 0.18], 0.025, 6);
  }
  b.line(head, DARK, [[-0.14, -0.19, 0.43], [0, -0.23, 0.45], [0.15, -0.16, 0.42]], 0.014);
  b.ball(head, '#cd8a7e', [0.07, -0.25, 0.39], [0.13, 0.17, 0.06]);
  const legs = [];
  for (const z of [-0.30, 0.32]) for (const x of [-0.19, 0.19]) {
    const hip = node(scene, visual, `dog-leg-${legs.length}`, x, 0.62, z);
    b.profile(hip,coat,[[-0.085,0.1],[0.085,0.1],[0.065,-0.32],[-0.065,-0.32]],0.18,[0,-0.13,0],null,surface);
    b.profile(hip,model.robot?'#5b6967':'#b58c55',panel(0.28,0.20,0.23),0.34,[0,-0.47,0.05],null,surface);
    if (model.robot) b.ball(hip, '#d4b56c', [0, -0.19, 0.09], [0.13, 0.13, 0.08]);
    legs.push(hip);
  }
  b.ball(visual, model.robot ? '#66756e' : '#8f4a42', [0, 1.01, 0.36], [0.50, 0.12, 0.39]);
  const tail = node(scene, visual, 'dog-tail', 0, 0.86, -0.43);
  b.ball(tail,dark,[0,0.10,-0.24],[0.16,0.22,0.64],[-0.45,0,0],surface);
  return { kind: 'dog', head, legs, tail, arms: [], elbows: [] };
}

function deathclaw(scene, visual, model, b) {
  b.ball(visual,model.skin,[0,0.93,-0.05],[0.91,1.00,0.67],[0.18,0,0],'scales');
  b.profile(visual,'#ccb077',[[-0.24,0.31],[0.24,0.31],[0.29,0.06],[0.16,-0.31],[-0.16,-0.31],[-0.29,0.06]],0.16,[0,0.92,0.25],null,'scales');
  const head = node(scene, visual, 'deathclaw-head', 0, 1.55, 0.19);
  head.scaling.set(1.18, 1.12, 1.08);
  b.profile(head,model.skin,[[-0.28,0.28],[0.28,0.28],[0.43,0.08],[0.30,-0.25],[-0.30,-0.25],[-0.43,0.08]],0.67,[0,0,0],null,'scales');
  b.profile(head,'#c9a76d',[[-0.24,0.12],[0.24,0.12],[0.28,-0.08],[-0.28,-0.09]],0.43,[0,-0.17,0.35],null,'scales');
  for (const x of [-0.23, 0.23]) {
    b.ball(head, '#f4ce6b', [x, 0.06, 0.293], [0.18, 0.13, 0.065]);
    b.box(head, DARK, [x, 0.06, 0.335], [0.035, 0.11, 0.024]);
    b.box(head, '#795d39', [x, 0.17, 0.26], [0.27, 0.06, 0.14], [0, 0, x < 0 ? -0.10 : 0.10]);
    b.cylinder(head, model.accent, [x * 1.5, 0.30, -0.05], 0.50, 0.21, [0.20, 0, x < 0 ? -0.42 : 0.42], 0.015, 7);
  }
  b.line(head, DARK, [[-0.24, -0.19, 0.46], [0, -0.26, 0.55], [0.24, -0.19, 0.46]], 0.026);
  for (const x of [-0.16, -0.06, 0.06, 0.16]) b.cylinder(head, CREAM, [x, -0.235, 0.51], 0.09, 0.025, [0, 0, Math.PI], 0.065, 5);
  const arms = [], legs = [];
  for (const side of [-1, 1]) {
    const arm = node(scene, visual, `deathclaw-arm-${side}`, side * 0.48, 1.27, 0.06);
    b.ball(arm,model.skin,[side*0.10,-0.20,0.04],[0.36,0.59,0.38],[0,0,side*0.24],'scales');
    b.profile(arm,model.skin,panel(0.37,0.28,0.22),0.32,[side*0.17,-0.47,0.13],null,'scales');
    for (const x of [-0.10, 0, 0.10]) b.cylinder(arm, model.accent, [side * 0.17 + x, -0.55, 0.29], 0.29, 0.035, [0.65, 0, Math.PI], 0.085, 6);
    arms.push(arm);
    const hip = node(scene, visual, `deathclaw-hip-${side}`, side * 0.28, 0.68, -0.03);
    b.ball(hip,model.skin,[0,-0.20,0],[0.35,0.48,0.37],null,'scales');
    b.profile(hip,'#977344',panel(0.41,0.24,0.22),0.55,[0,-0.50,0.16],null,'scales');
    for (const x of [-0.1, 0.03, 0.14]) b.cylinder(hip, model.accent, [x, -0.53, 0.39], 0.17, 0.075, [Math.PI / 2, 0, 0], 0.015, 6);
    legs.push(hip);
  }
  const tail = node(scene, visual, 'deathclaw-tail', 0, 0.69, -0.37);
  b.ball(tail,model.skin,[0,-0.05,-0.39],[0.31,0.28,0.90],[-0.2,0,0],'scales');
  b.cylinder(tail, '#967143', [0, -0.06, -0.99], 0.55, 0.24, [-Math.PI / 2, 0, 0], 0.015, 8);
  for (let index = 0; index < 4; index++) b.cylinder(visual, '#8d6b40', [0, 1.48 - index * 0.14, -0.30], 0.20, 0.15, [-0.5, 0, 0], 0.015, 5);
  b.reshape(visual, 1.04, 0.92, 1.03);
  for (const arm of arms) { arm.position.y *= 0.92; b.reshape(arm, 1.06, 0.84, 1.03); }
  for (const hip of legs) { hip.position.y *= 0.92; b.reshape(hip, 1.12, 0.92, 1.08); }
  tail.position.y *= 0.92; b.reshape(tail, 1.06, 0.92, 0.87);
  return { kind: 'deathclaw', head, arms, legs, elbows: [], tail };
}

/**
 * Approved painted characters are the default. The former volumetric geometry is
 * available explicitly for the legacy gallery and tests. Every style preserves
 * the scene-owned root and deterministic animation interface.
 */
export function createShelterCharacter(scene, { unitId, stars = 1, side = 'blue', uid, characterStyle } = {}) {
  if (unitId === 'piper' && characterStyle === 'illustrated-3d') return createIllustratedPiper(scene, { stars, side, uid });
  if (!['procedural', 'legacy3D'].includes(characterStyle)) return createIllustratedRosterCharacter(scene, { unitId, stars, side, uid });
  const model = getShelterModel(unitId);
  const name = `shelter-${uid || `${unitId}-${++nextCharacter}`}`;
  const shared = acquireCharacterMaterials(scene);
  const root = node(scene, null, name);
  root.metadata = { unitId, uid, side, artStyle: SHELTER_ART_DIRECTION.name, procedural: true };
  const scale = 1 + (clamp(Number(stars) || 1, 1, 3) - 1) * 0.035;
  root.scaling.setAll(scale);
  const visual = node(scene, root, `${name}-visual`);
  const b = meshBuilder(scene, shared.material, name);
  const rig = model.kind === 'dog' ? dog(scene, visual, model, b) : model.kind === 'deathclaw' ? deathclaw(scene, visual, model, b) : human(scene, visual, model, b);
  const meshes = b.finish();
  const phase = [...unitId].reduce((sum, char) => sum + char.charCodeAt(0), 0) % 17 / 17 * Math.PI * 2;
  const rangedWeapon = ['rifle', 'musket', 'energy', 'minigun', 'smg', 'pistol'].includes(model.weapon);
  let disposed = false;
  const animate = ({ time = 0, action = 'idle', speed = 1, alive = true, attackProgress, presentationSpeed = 1, role, hitAge, attackMode } = {}) => {
    if (disposed) return;
    const t = Number.isFinite(time) ? time : 0;
    const pace = (Number.isFinite(speed) ? clamp(speed, 0.1, 4) : 1) * (Number.isFinite(presentationSpeed) ? clamp(presentationSpeed, 0.25, 4) : 1);
    const wave = Math.sin(t * 7 * pace + phase);
    const idle = Math.sin(t * 2.2 * pace + phase);
    const classRole = String(role || '').toLowerCase();
    visual.position.set(0, 0, 0); visual.rotation.set(0, 0, 0);
    rig.head.rotation.set(0, idle * 0.035, idle * 0.025);
    rig.legs.forEach(limb => limb.rotation.set(0, 0, 0));
    rig.arms.forEach((limb, index) => limb.rotation.set(-0.22, 0, index ? -0.06 : 0.06));
    rig.elbows.forEach(limb => limb.rotation.set(-0.35, 0, 0));
    if (rig.weaponNode) rig.weaponNode.rotation.set(rangedWeapon ? 0.57 : 0, 0, 0);
    if (rig.tail) rig.tail.rotation.set(0, Math.sin(t * 5 * pace + phase) * (rig.kind === 'dog' ? 0.3 : 0.12), 0);
    visual.position.y = idle * 0.012;
    if (!alive || action === 'death' || action === 'dead') {
      visual.rotation.z = -1.38; visual.position.y = 0.13; visual.position.x = 0.38;
      rig.head.rotation.z = -0.12;
      rig.arms.forEach((limb, index) => { limb.rotation.z = index ? -0.3 : 0.5; });
      return;
    }
    if (['victory', 'win', 'celebrate'].includes(action)) {
      const cheer = Math.sin(t * 5 * pace);
      rig.arms.forEach((limb, index) => { limb.rotation.x = -1.7 - cheer * 0.08; limb.rotation.z = index ? -0.35 : 0.35; });
      visual.position.y = 0.05 + Math.abs(cheer) * 0.03;
      rig.head.rotation.x = 0.08;
    } else if (['move', 'moving', 'walk', 'run'].includes(action)) {
      visual.position.y = Math.abs(wave) * 0.045;
      rig.legs.forEach((limb, index) => { limb.rotation.x = wave * (index % 2 ? -0.65 : 0.65); });
      rig.arms.forEach((limb, index) => { limb.rotation.x = wave * (index ? -0.42 : 0.42) - 0.18; });
      rig.head.rotation.x = 0.05;
    } else if (['windup', 'attack'].includes(action)) {
      const progress = Number.isFinite(attackProgress) ? clamp(attackProgress, 0, 1) : 0.65 + Math.sin(t * 11) * 0.15;
      const melee = attackMode === 'melee' || ['fist', 'knife', 'bat', 'club', 'hammer', 'wrench', 'claws', 'bite'].includes(model.weapon);
      if (rig.kind === 'dog' || rig.kind === 'deathclaw') { rig.head.rotation.x = -0.25; visual.position.z = action === 'attack' ? 0.11 : 0; }
      else if (melee) {
        const heavy = classRole === 'vanguard' || ['club', 'hammer', 'claws'].includes(model.weapon);
        rig.arms.forEach((limb, index) => { limb.rotation.x = action === 'windup' ? -1.5 * progress : heavy ? -1.05 : -0.8; limb.rotation.z = (index ? -1 : 1) * (action === 'windup' ? 0.25 : 0.1); });
        visual.rotation.y = action === 'windup' ? -0.20 : 0.14;
        if (action === 'attack') visual.position.z = heavy ? 0.08 : 0.04;
      } else {
        const sniper = classRole === 'sniper' || ['rifle', 'musket'].includes(model.weapon);
        rig.arms.forEach(limb => { limb.rotation.x = sniper ? -1.05 : -0.85; });
        rig.elbows.forEach(limb => { limb.rotation.x = sniper ? -0.7 : -0.55; });
        visual.position.z = action === 'attack' ? (sniper ? -0.05 : -0.035) : sniper ? 0.01 : 0;
      }
      rig.head.rotation.x = -0.05;
    } else if (['casting', 'cast', 'ability', 'revive'].includes(action)) {
      const caster = classRole === 'caster';
      rig.arms.forEach((limb, index) => { limb.rotation.x = caster ? -1.7 : -1.5; limb.rotation.z = index ? (caster ? -0.36 : -0.28) : (caster ? 0.36 : 0.28); });
      rig.elbows.forEach(limb => { limb.rotation.x = -0.35; });
      rig.head.rotation.x = -0.08;
      visual.position.y = (caster ? 0.05 : 0.035) + Math.sin(t * 8 * pace) * 0.012;
    } else if (['stunned', 'stun'].includes(action)) {
      rig.head.rotation.z = Math.sin(t * 15 * pace) * 0.16;
      visual.rotation.z = Math.sin(t * 8 * pace) * 0.05;
      rig.arms.forEach(limb => { limb.rotation.x = 0.1; });
    } else if (action === 'dodge') {
      visual.rotation.z = classRole === 'vanguard' ? 0.12 : 0.20; visual.position.x = classRole === 'vanguard' ? 0.05 : 0.08;
    } else if (action === 'hit' || Number.isFinite(hitAge) && hitAge >= 0 && hitAge < .35) {
      const kick = Math.exp(-Math.max(0, Number.isFinite(hitAge) ? hitAge : 0) * 14) * (classRole === 'vanguard' ? 1.35 : 1);
      visual.rotation.x = -0.08 * kick; visual.position.z = -0.045 * kick;
      rig.head.rotation.x = -0.12 * kick;
    } else if (classRole === 'sniper') {
      rig.arms[1].rotation.x = -0.55; rig.elbows[1].rotation.x = -0.45;
    }
    // Arm flex raises the hands; counter-rotate a gun at its grip so it keeps
    // aiming forward instead of inheriting an upward-pointing elbow rotation.
    if (rangedWeapon && rig.weaponNode) rig.weaponNode.rotation.x = -rig.arms[1].rotation.x - rig.elbows[1].rotation.x;
  };
  animate();
  return {
    root, meshes, rig, model, procedural: true,
    animate,
    setSelected: selected => {
      if (disposed) return;
      for (const mesh of meshes) {
        // Facial ink and hair stay readable; the scene already supplies a gold
        // selection ring. Only outer garment/armor/gear surfaces get a gold edge.
        const highlighted=selected && !['flat','hair'].includes(mesh.metadata.surface);
        mesh.outlineColor=Color3.FromHexString(highlighted?'#efc66d':SHELTER_ART_DIRECTION.outline);
        mesh.outlineWidth=highlighted?0.022:0.013;
      }
    },
    dispose: () => { if (disposed) return; disposed = true; root.dispose(false, false); shared.release(); },
  };
}
