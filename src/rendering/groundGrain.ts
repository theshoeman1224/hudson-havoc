import { Constants } from '@babylonjs/core/Engines/constants';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import type { Scene } from '@babylonjs/core/scene';
import { createRandom } from '../core/random';

const PIXELS = 256;
const SPOTS = 900;
/** Radius of a spot in pixels. One pixel is 6 cm on the ground. */
const SMALLEST = 1.5;
const LARGEST = 6;
/** Strongest change of brightness by one spot. */
const CONTRAST = 0.09;
/** Leaves room for brighter spots, as a texture can only darken. */
const MIDDLE = 0.8;

/**
 * Brightness of soft spots around 1, row by row. Opposite edges fit together. The corner stays
 * exactly 1, because everything that is not ground takes its brightness from there.
 */
export function grainPattern(): Float32Array {
  const random = createRandom(7);
  const pattern = new Float32Array(PIXELS * PIXELS).fill(1);
  for (let spot = 0; spot < SPOTS; spot += 1) {
    const radius = SMALLEST + (LARGEST - SMALLEST) * random() ** 2;
    const strength = (random() * 2 - 1) * CONTRAST;
    const [atX, atY] = [random() * PIXELS, random() * PIXELS];
    const reach = Math.ceil(radius);
    for (let y = -reach; y <= reach; y += 1) {
      for (let x = -reach; x <= reach; x += 1) {
        const share = 1 - Math.hypot(x, y) / radius;
        if (share > 0) {
          const column = (Math.floor(atX) + x + PIXELS) % PIXELS;
          const row = (Math.floor(atY) + y + PIXELS) % PIXELS;
          const index = row * PIXELS + column;
          pattern[index] = (pattern[index] ?? 1) + strength * Math.min(share * 2, 1);
        }
      }
    }
  }
  // Smoothing mixes the four pixels around the corner.
  for (const index of [0, PIXELS - 1, (PIXELS - 1) * PIXELS, PIXELS * PIXELS - 1]) {
    pattern[index] = 1;
  }
  return pattern;
}

/** Faint spots on streets and grass. Without them, nothing on the ground shows how fast it passes. */
export function createGroundGrain(scene: Scene): RawTexture {
  const pixels = new Uint8Array(PIXELS * PIXELS * 4).fill(255);
  grainPattern().forEach((brightness, index) => {
    pixels.fill(Math.round(Math.min(brightness * MIDDLE, 1) * 255), index * 4, index * 4 + 3);
  });
  const texture = RawTexture.CreateRGBATexture(
    pixels,
    PIXELS,
    PIXELS,
    scene,
    true,
    false,
    Constants.TEXTURE_TRILINEAR_SAMPLINGMODE,
  );
  texture.wrapU = Constants.TEXTURE_WRAP_ADDRESSMODE;
  texture.wrapV = Constants.TEXTURE_WRAP_ADDRESSMODE;
  texture.anisotropicFilteringLevel = 4;
  texture.level = 1 / MIDDLE;
  return texture;
}
