import { Engine } from '@babylonjs/core/Engines/engine';
import { Scene } from '@babylonjs/core/scene';
import { TargetCamera } from '@babylonjs/core/Cameras/targetCamera';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CHARACTER_IDS, COSTUME_IDS } from '../src/config/costumes';
import { RiderAnimator, SKELETON } from '../src/player/riderAnimator';
import { SCOOTER_IDS } from '../src/config/scooters';
import { buildScooter } from '../src/rendering/scooterModels';
import { RiderRig } from '../src/rendering/character/riderRig';

/** Bake the real rig once for the menu. Rows are costumes, columns are front/back per character. */
export async function render(scooters = false): Promise<string> {
  const width = 400,
    height = scooters ? 340 : 560;
  const canvas = document.createElement('canvas');
  canvas.width = width * 2;
  canvas.height = height * 2;
  const sheet = document.createElement('canvas');
  sheet.width = width * (scooters ? SCOOTER_IDS.length : CHARACTER_IDS.length * 2);
  sheet.height = height * (scooters ? 1 : COSTUME_IDS.length);
  const context = sheet.getContext('2d');
  if (!context) throw new Error('Canvas unavailable');
  context.imageSmoothingQuality = 'high';
  const engine = new Engine(canvas, true, { preserveDrawingBuffer: true, alpha: true });
  const scene = new Scene(engine);
  scene.clearColor = new Color4(0, 0, 0, 0);
  const camera = new TargetCamera('studio', Vector3.Zero(), scene);
  camera.fov = 0.382;
  const sky = new HemisphericLight('sky', Vector3.Up(), scene);
  sky.intensity = 0.71;
  sky.groundColor = new Color3(0.52, 0.52, 0.65);
  const sun = new DirectionalLight('key', new Vector3(0.52, -1, -0.84), scene);
  sun.intensity = 0.79;
  const rim = new DirectionalLight('rim', new Vector3(-0.82, -0.2, 0.9), scene);
  rim.intensity = 0.56;
  rim.diffuse = new Color3(0.78, 0.92, 1);
  const material = new StandardMaterial('paint', scene);
  material.specularColor = new Color3(0.063, 0.063, 0.063);
  if (scooters) {
    camera.position.set(3.18, 1.64, 2.54);
    sun.direction.x = -0.52;
    for (const [index, id] of SCOOTER_IDS.entries()) {
      const { bars, deck } = buildScooter(scene, material, id);
      camera.setTarget(new Vector3(0, 0.56, id === 'quackzilla' ? 0.18 : 0));
      bars.position.z = SKELETON.columnZ;
      await scene.whenReadyAsync();
      scene.render();
      context.drawImage(canvas, index * width, 0, width, height);
      bars.dispose();
      deck.dispose();
    }
    engine.dispose();
    return sheet.toDataURL('image/webp', 0.94);
  }
  const { bars } = buildScooter(scene, material, 'classic');
  bars.position.z = SKELETON.columnZ;
  const rig = new RiderRig(scene, material, {
    character: CHARACTER_IDS[0],
    costume: COSTUME_IDS[0],
  });
  const drawRider = async (column: number, row: number, back: boolean): Promise<void> => {
    camera.position.set(back ? -2.4 : 3.38, back ? 2.673 : 2.12, back ? -6.3 : 6.17);
    camera.setTarget(new Vector3(0, 1.072, 0));
    sun.direction.z = back ? 0.84 : -0.84;
    rim.direction.z = back ? -0.9 : 0.9;
    await scene.whenReadyAsync();
    scene.render();
    context.drawImage(canvas, column * width, row * height, width, height);
  };
  for (const [row, costume] of COSTUME_IDS.entries()) {
    for (const [index, character] of CHARACTER_IDS.entries()) {
      rig.setAppearance({ character, costume });
      rig.apply(new RiderAnimator().pose, true);
      await drawRider(index * 2, row, false);
      await drawRider(index * 2 + 1, row, true);
    }
  }
  engine.dispose();
  return sheet.toDataURL('image/webp', 0.94);
}
