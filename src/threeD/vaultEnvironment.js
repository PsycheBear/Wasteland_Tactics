import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { Texture } from '@babylonjs/core/Materials/Textures/texture.js';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder.js';
import { CreateTorus } from '@babylonjs/core/Meshes/Builders/torusBuilder.js';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder.js';
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder.js';

const base = (import.meta.env.BASE_URL || '/').replace(/\/$/, '');
export const VAULT_WALL_URL = `${base}/images/environments/vault-training-wall-v4.png`;
export const VAULT_WALL_SIZE = Object.freeze({ width: 9.6, height: 9.6 * 941 / 1672 });

/** A cutaway room around the board. Every tall prop is outside the hex footprint. */
export function buildVaultEnvironment(scene, { material, box, decorate }) {
  const cream = material('vault-cream', '#ead9b3', { surface: 'concrete' });
  const lightCream = material('vault-light-cream', '#f0e2c5', { surface: 'paintedmetal' });
  const blue = material('vault-blue', '#34799d', { surface: 'paintedmetal' });
  const deepBlue = material('vault-deep-blue', '#254d68', { surface: 'paintedmetal' });
  const yellow = material('vault-yellow', '#efbc48', { surface: 'paintedmetal' });
  const steel = material('vault-pipe-steel', '#77939b', { surface: 'steel' });
  const ink = material('vault-ink', '#293f47', { surface: 'rubber' });
  const wood = material('workbench-wood', '#ad8855', { surface: 'wood' });
  const light = material('vault-warm-lamp', '#ffe7a3', { unlit: true });
  const screen = material('terminal-green', '#a8ed95', { unlit: true });
  const floor = ['#e9ddc2', '#e3d5b5', '#eee2c9', '#ddcfaf'].map((color, index) => material(`training-floor-${index}`, color, { surface: 'concrete' }));

  box('vault-foundation', 0, -.54, -.08, 14, .9, 13.3, deepBlue);
  box('vault-deck', 0, -.07, -.08, 13.5, .32, 12.95, cream);
  // A thick yellow lip makes the cutaway read as one room rather than a floating sand board.
  box('vault-front-fascia', 0, -.29, 6.51, 13.98, .33, .2, blue);
  box('vault-front-gold-trim', 0, -.09, 6.63, 13.98, .13, .12, yellow);
  for (const sign of [-1, 1]) {
    box(`vault-side-skirting-${sign}`, sign * 6.72, .08, -.06, .2, .35, 12.95, blue);
    box(`vault-side-gold-trim-${sign}`, sign * 6.76, .28, -.06, .1, .08, 12.95, yellow);
    // Rear walls and columns are behind the last row, leaving silhouettes and drop targets clear.
    box(`vault-wall-wing-${sign}`, sign * 5.83, 2.9, -6.63, 2.05, 5.9, .38, cream);
    box(`vault-wall-wainscot-${sign}`, sign * 5.83, .86, -6.40, 2.05, 1.65, .12, blue);
    box(`vault-wall-wing-stripe-${sign}`, sign * 5.83, 1.75, -6.30, 2.05, .17, .12, yellow);
    box(`vault-rear-column-${sign}`, sign * 6.84, 2.91, -6.35, .48, 6.12, .7, deepBlue, true);
    box(`vault-column-front-${sign}`, sign * 6.84, 2.87, -5.95, .28, 5.85, .16, blue);
    box(`vault-column-foot-${sign}`, sign * 6.84, .23, -6.16, .7, .46, .96, yellow, true);
    box(`vault-column-cap-${sign}`, sign * 6.84, 5.83, -6.16, .7, .37, .96, yellow, true);
    // The low, open side frame keeps the front of the diorama cut away.
    box(`vault-side-cutaway-${sign}`, sign * 6.96, .58, -.15, .28, 1.14, 11.7, deepBlue);
    box(`vault-side-cutaway-panel-${sign}`, sign * 6.79, .59, -.15, .08, .77, 11.7, blue);
    box(`vault-side-cutaway-cap-${sign}`, sign * 6.92, 1.2, -.15, .37, .13, 11.7, yellow);
  }
  box('vault-rear-lintel', 0, 5.86, -6.58, 14.12, .5, .76, deepBlue, true);
  box('vault-rear-lintel-gold', 0, 6.13, -6.16, 14.12, .15, .17, yellow);
  box('vault-art-inset', 0, 2.91, -6.52, 9.83, 5.69, .2, ink);

  // This is a vertical illustrated wall, never a billboard character or a floor texture.
  // Its aspect ratio is the source image's exact ratio; the 3D frame supplies depth.
  const wallMaterial = new StandardMaterial('vault-illustrated-wall', scene);
  const wallTexture = new Texture(VAULT_WALL_URL, scene, false, true, Texture.TRILINEAR_SAMPLINGMODE);
  wallTexture.wrapU = Texture.CLAMP_ADDRESSMODE; wallTexture.wrapV = Texture.CLAMP_ADDRESSMODE;
  wallTexture.anisotropicFilteringLevel = 4;
  wallMaterial.diffuseColor = Color3.Black(); wallMaterial.specularColor = Color3.Black();
  // StandardMaterial adds this constant to emissiveTexture; white would wash out the art.
  wallMaterial.emissiveColor = Color3.Black(); wallMaterial.emissiveTexture = wallTexture;
  wallMaterial.disableLighting = true; wallMaterial.backFaceCulling = false;
  wallMaterial.metadata = { kind: 'vault-wall-art', url: VAULT_WALL_URL };
  const wall = CreatePlane('vault-illustrated-wall', { ...VAULT_WALL_SIZE }, scene);
  wall.rotation.y = Math.PI; wall.position.set(0, .15 + VAULT_WALL_SIZE.height / 2, -6.39);
  decorate(wall, wallMaterial); wall.receiveShadows = false;
  wall.metadata = { kind: 'environment', feature: 'vault-wall-art', artUrl: VAULT_WALL_URL };

  const cylinder = (name, x, y, z, height, diameter, mat, axis = 'y', cast = false) => {
    const mesh = CreateCylinder(name, { height, diameter, tessellation: 12 }, scene);
    mesh.position.set(x, y, z);
    if (axis === 'x') mesh.rotation.z = Math.PI / 2;
    if (axis === 'z') mesh.rotation.x = Math.PI / 2;
    return decorate(mesh, mat, cast);
  };
  const sphere = (name, x, y, z, diameter, mat) => {
    const mesh = CreateSphere(name, { diameter, segments: 8 }, scene);
    mesh.position.set(x, y, z); return decorate(mesh, mat);
  };
  const wheel = (name, x, y, z) => {
    const ring = CreateTorus(name, { diameter: .47, thickness: .075, tessellation: 16 }, scene);
    ring.rotation.x = Math.PI / 2; ring.position.set(x, y, z); decorate(ring, yellow, true);
    for (const angle of [0, Math.PI / 2]) {
      const spoke = box(`${name}-spoke-${angle}`, x, y, z, .39, .055, .07, yellow);
      spoke.rotation.z = angle;
    }
    cylinder(`${name}-hub`, x, y, z + .02, .15, .15, steel, 'z');
  };
  // Broad readable pipe silhouettes, collars and valves rather than scattered scrap.
  for (const sign of [-1, 1]) {
    cylinder(`vault-side-service-pipe-${sign}`, sign * 7.08, 1.68, -.25, 10.9, .18, steel, 'z');
    for (const z of [-5.25, -2, 1.5, 4.75]) {
      cylinder(`vault-pipe-collar-${sign}-${z}`, sign * 7.08, 1.68, z, .16, .29, blue, 'z');
      box(`vault-pipe-bracket-${sign}-${z}`, sign * 7, 1.68, z, .38, .43, .12, deepBlue);
    }
    cylinder(`vault-service-riser-${sign}`, sign * 6.25, 3.74, -6.06, 2.8, .22, steel);
    cylinder(`vault-service-cross-${sign}`, sign * 5.82, 5.06, -6.06, .85, .22, steel, 'x');
    sphere(`vault-pipe-elbow-${sign}`, sign * 6.25, 5.06, -6.06, .25, steel);
    wheel(`vault-valve-${sign}`, sign * 6.25, 3.38, -5.87);
    box(`vault-lamp-back-${sign}`, sign * 5.54, 4.34, -6.1, .68, .81, .24, deepBlue);
    box(`vault-lamp-glass-${sign}`, sign * 5.54, 4.34, -5.94, .43, .59, .12, light);
    for (const y of [4.12, 4.35, 4.57]) box(`vault-lamp-cage-${sign}-${y}`, sign * 5.54, y, -5.85, .56, .045, .07, blue);
    box(`vault-lamp-cage-upright-${sign}`, sign * 5.54, 4.34, -5.84, .045, .72, .07, blue);
  }

  // Equipment stays in the rear service bays, beyond the playable hex caps.
  const terminalX = 5.58;
  box('vault-terminal-cabinet', terminalX, .65, -5.95, 1.14, 1.14, .56, blue, true);
  box('vault-terminal-counter', terminalX, 1.28, -5.96, 1.35, .15, .76, lightCream, true);
  box('vault-terminal-shell', terminalX, 1.82, -5.97, .94, .95, .43, ink, true);
  box('vault-terminal-bezel', terminalX, 1.85, -5.71, .79, .68, .11, yellow);
  box('vault-terminal-display', terminalX, 1.87, -5.64, .64, .5, .04, screen);
  for (let line = 0; line < 3; line++) box(`vault-terminal-display-line-${line}`, terminalX + .02 * line, 1.99 - line * .115, -5.61, .43 - line * .07, .025, .012, deepBlue);
  box('vault-terminal-keyboard', terminalX, 1.38, -5.69, .79, .08, .25, ink);
  for (const x of [terminalX - .3, terminalX + .3]) box(`vault-terminal-cabinet-handle-${x}`, x, .8, -5.64, .06, .3, .06, yellow);

  const benchX = -5.58;
  box('vault-workbench-top', benchX, 1.2, -5.96, 1.45, .16, .69, wood, true);
  for (const x of [benchX - .55, benchX + .55]) box(`vault-workbench-leg-${x}`, x, .61, -5.97, .14, 1.15, .53, blue, true);
  box('vault-workbench-drawer', benchX, .97, -5.96, 1.13, .32, .48, blue);
  box('vault-workbench-handle', benchX, .97, -5.69, .35, .06, .08, yellow);
  box('vault-toolbox-body', benchX - .12, 1.47, -5.96, .72, .38, .42, yellow, true);
  box('vault-toolbox-lid', benchX - .12, 1.68, -5.96, .77, .07, .47, deepBlue);
  box('vault-toolbox-handle', benchX - .12, 1.78, -5.96, .35, .07, .1, steel);
  cylinder('vault-workbench-canister', benchX + .5, 1.49, -5.96, .43, .23, steel);

  // Clean inset accents reinforce the two teams without coloring their entire floors.
  for (const z of [-5.66, 5.66]) {
    box(`training-deck-end-blue-${z}`, 0, .107, z, 10.9, .025, .17, blue);
    for (const x of [-4.5, 4.5]) box(`training-deck-end-gold-${x}-${z}`, x, .125, z, .5, .025, .18, yellow);
  }
  return { floor, yellow, wall };
}
