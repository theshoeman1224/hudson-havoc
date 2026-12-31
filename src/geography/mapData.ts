/** Files made by tools/world-generator. Lengths in chunks are whole centimeters. */
export const FORMAT_VERSION = 4;
/** Drawn from bottom to top. */
export const LAYER_NAMES = ['water', 'parking', 'path', 'road', 'white', 'yellow'] as const;
export type LayerName = (typeof LAYER_NAMES)[number];
/** Openings in walls refer to these by index. */
export const OPENING_KINDS = ['window', 'door', 'garage', 'white-door', 'trim', 'siding'] as const;
export type OpeningKind = (typeof OPENING_KINDS)[number];
/** Numbers per opening in `ChunkData.openings`. */
export const OPENING_SIZE = 8;
/** Numbers per tree in `ChunkData.trees`. */
export const TREE_SIZE = 5;
/** Edge length of a cell in `ChunkData.surface`, in meters. */
export const SURFACE_CELL = 2;

export interface ChunkEntry {
  readonly id: string;
  /** Position in the grid; chunk (0, 0) has the map origin at its southwest corner. */
  readonly column: number;
  readonly row: number;
  readonly file: string;
}

export function chunkId(column: number, row: number): string {
  return `${column}_${row}`;
}

/** Whoever has to be named for the data. */
export interface Credit {
  readonly text: string;
  readonly url: string;
}

export interface MapManifest {
  readonly id: string;
  readonly name: string;
  /** In meters. */
  readonly chunkSize: number;
  readonly terrainStep: number;
  readonly lowest: number;
  readonly highest: number;
  readonly spawn: {
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly heading: number;
  };
  readonly attribution: readonly Credit[];
  /** File with the lanes for traffic. */
  readonly lanes: string;
  readonly chunks: readonly ChunkEntry[];
}

export interface MeshData {
  readonly positions: readonly number[];
  readonly indices: readonly number[];
}

export interface BuildingPart {
  readonly id: number;
  /** From 0 to 999; picks a color. */
  readonly look: number;
  /** Length of the building's run in `indices`. */
  readonly indexCount: number;
  /** 0xrrggbb, or -1 if unknown. */
  readonly wall: number;
  readonly roof: number;
}

/** Positions are relative to the chunk's southwest corner; heights are relative to the origin. */
export interface ChunkData {
  readonly id: string;
  /** Row by row from the southwest corner, with both edges. */
  readonly heights: readonly number[];
  readonly layers: Readonly<Record<LayerName, MeshData>>;
  readonly buildings: MeshData & { readonly parts: readonly BuildingPart[] };
  /**
   * Kind, x, y and z of the middle of the lower edge, x and z of the direction out of the wall in
   * thousandths, width and height of each window and door.
   */
  readonly openings: readonly number[];
  /** x, y, z, height and kind of each tree: 0 has needles and 1 has leaves. */
  readonly trees: readonly number[];
  /** One digit per surface cell: 0 is grass and 1 is paved. */
  readonly surface: string;
}

type Json = Readonly<Record<string, unknown>>;

function fail(where: string, problem: string): never {
  throw new Error(`Invalid map data in ${where}: ${problem}`);
}

function readObject(value: unknown, where: string): Json {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Json)
    : fail(where, 'expected an object');
}

function readArray(value: unknown, where: string): readonly unknown[] {
  return Array.isArray(value) ? value : fail(where, 'expected a list');
}

function readNumber(value: unknown, where: string): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? value
    : fail(where, 'expected a number');
}

function readPositive(value: unknown, where: string): number {
  const number = readNumber(value, where);
  return number > 0 ? number : fail(where, 'must be positive');
}

function readText(value: unknown, where: string): string {
  return typeof value === 'string' && value !== '' ? value : fail(where, 'expected a text');
}

function readIntegers(value: unknown, where: string): readonly number[] {
  const list = readArray(value, where);
  return list.every(Number.isSafeInteger)
    ? (list as readonly number[])
    : fail(where, 'expected whole numbers');
}

function readFileName(value: unknown, where: string): string {
  const file = readText(value, where);
  return /^[\w-]+\.json$/.test(file) ? file : fail(where, 'the file must be a plain name');
}

function assertVersion({ version }: Json, where: string): void {
  if (version !== FORMAT_VERSION) {
    fail(where, `version ${String(version)} is not supported`);
  }
}

export function parseManifest(value: unknown): MapManifest {
  const where = 'manifest';
  const data = readObject(value, where);
  assertVersion(data, where);
  const chunkSize = readPositive(data.chunkSize, `${where}.chunkSize`);
  const terrainStep = readPositive(data.terrainStep, `${where}.terrainStep`);
  if (!Number.isInteger(chunkSize / terrainStep)) {
    fail(where, 'chunkSize must be a multiple of terrainStep');
  }
  const ids = new Set<string>();
  const chunks = readArray(data.chunks, `${where}.chunks`).map((item, index): ChunkEntry => {
    const at = `${where}.chunks[${index}]`;
    const entry = readObject(item, at);
    const id = readText(entry.id, `${at}.id`);
    const file = readFileName(entry.file, `${at}.file`);
    const [column, row] = readIntegers([entry.column, entry.row], at) as [number, number];
    if (id !== chunkId(column, row) || ids.has(id)) {
      fail(at, `wrong or repeated id "${id}"`);
    }
    ids.add(id);
    return { id, column, row, file };
  });
  const spawn = readObject(data.spawn, `${where}.spawn`);
  const [x, y, z, heading] = (['x', 'y', 'z', 'heading'] as const).map((name) =>
    readNumber(spawn[name], `${where}.spawn.${name}`),
  ) as [number, number, number, number];
  if (!ids.has(chunkId(Math.floor(x / chunkSize), Math.floor(z / chunkSize)))) {
    fail(where, 'the spawn point is outside the map');
  }
  const attribution = readArray(data.attribution, `${where}.attribution`).map((item, index) => {
    const at = `${where}.attribution[${index}]`;
    const credit = readObject(item, at);
    const url = readText(credit.url, `${at}.url`);
    if (!url.startsWith('https://')) {
      fail(at, 'the link must use https');
    }
    return { text: readText(credit.text, `${at}.text`), url };
  });
  if (attribution.length === 0) {
    fail(where, 'the attribution is missing');
  }
  return {
    id: readText(data.id, `${where}.id`),
    name: readText(data.name, `${where}.name`),
    chunkSize,
    terrainStep,
    lowest: readNumber(data.lowest, `${where}.lowest`),
    highest: readNumber(data.highest, `${where}.highest`),
    spawn: { x, y, z, heading },
    attribution,
    lanes: readFileName(data.lanes, `${where}.lanes`),
    chunks,
  };
}

function readMesh(value: unknown, where: string): MeshData {
  const data = readObject(value, where);
  const positions = readIntegers(data.positions, `${where}.positions`);
  const indices = readIntegers(data.indices, `${where}.indices`);
  if (positions.length % 3 !== 0 || indices.length % 3 !== 0) {
    fail(where, 'incomplete triangles');
  }
  if (!indices.every((index) => index >= 0 && index < positions.length / 3)) {
    fail(where, 'index out of range');
  }
  return { positions, indices };
}

/** Checks a chunk against its manifest entry, so that a mixed-up file cannot leave a hole. */
export function parseChunk(
  value: unknown,
  { id }: ChunkEntry,
  { chunkSize, terrainStep }: Pick<MapManifest, 'chunkSize' | 'terrainStep'>,
): ChunkData {
  const where = `chunk ${id}`;
  const data = readObject(value, where);
  assertVersion(data, where);
  if (data.id !== id) {
    fail(where, `the file is for chunk "${String(data.id)}"`);
  }
  const heights = readIntegers(data.heights, `${where}.heights`);
  if (heights.length !== (chunkSize / terrainStep + 1) ** 2) {
    fail(where, 'wrong number of heights');
  }
  const layers = readObject(data.layers, `${where}.layers`);
  const readLayer = (name: LayerName): MeshData => readMesh(layers[name], `${where}.${name}`);
  const buildings = readMesh(data.buildings, `${where}.buildings`);
  const parts = readArray(readObject(data.buildings, where).parts, `${where}.buildings.parts`).map(
    (item): BuildingPart => {
      const values = readIntegers(item, `${where}.buildings.parts`);
      const [partId, look, indexCount, wall, roof] = values;
      if (
        partId === undefined ||
        look === undefined ||
        !indexCount ||
        wall === undefined ||
        roof === undefined
      ) {
        return fail(where, 'incomplete building');
      }
      return { id: partId, look, indexCount, wall, roof };
    },
  );
  if (parts.reduce((sum, { indexCount }) => sum + indexCount, 0) !== buildings.indices.length) {
    fail(where, 'buildings do not add up');
  }
  const openings = readIntegers(data.openings, `${where}.openings`);
  const areKindsKnown = openings.every(
    (value, index) => index % OPENING_SIZE !== 0 || OPENING_KINDS[value] !== undefined,
  );
  if (openings.length % OPENING_SIZE !== 0 || !areKindsKnown) {
    fail(where, 'wrong window or door');
  }
  const trees = readIntegers(data.trees, `${where}.trees`);
  if (trees.length % TREE_SIZE !== 0) {
    fail(where, 'incomplete tree');
  }
  const { surface } = data;
  const isSurface = typeof surface === 'string' && /^[01]*$/.test(surface);
  if (!isSurface || surface.length !== Math.floor(chunkSize / SURFACE_CELL) ** 2) {
    fail(where, 'wrong surface');
  }
  return {
    id,
    heights,
    layers: {
      water: readLayer('water'),
      parking: readLayer('parking'),
      path: readLayer('path'),
      road: readLayer('road'),
      white: readLayer('white'),
      yellow: readLayer('yellow'),
    },
    buildings: { ...buildings, parts },
    openings,
    trees,
    surface: surface,
  };
}
