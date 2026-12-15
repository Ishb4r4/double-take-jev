// Faceted display model following the supplied TypeSafe favicon. Used for
// the interactive cover, never for the optical match or the model prompt.
import { Shape, Path, Vector2, ExtrudeGeometry } from "three";
import { toCreasedNormals } from "three/addons/utils/BufferGeometryUtils.js";

const outer = [
  [200, 50],
  [256.5, 86.7],
  [256.5, 138.2],
  [303, 168.5],
  [303, 283.2],
  [200, 350],
  [143.6, 313.4],
  [143.6, 260.3],
  [97, 230],
  [97, 116.9],
];
const windows = [
  [
    [116.5, 127.5],
    [190.3, 79.4],
    [190.3, 108],
    [143.6, 138.4],
    [143.6, 189.2],
    [116.5, 206.8],
  ],
  [
    [209.75, 79.45],
    [237, 97.1],
    [237, 125.5],
    [209.75, 108],
  ],
  [
    [171.1, 143.5],
    [200, 124.8],
    [228.9, 143.5],
    [200, 162.25],
  ],
  [
    [163.1, 161.6],
    [190.3, 179.3],
    [190.3, 207],
    [163.1, 189.25],
  ],
  [
    [124.65, 224.7],
    [153.25, 206.1],
    [181.9, 224.7],
    [153.25, 243.35],
  ],
  [
    [163.1, 260.4],
    [209.75, 230],
    [209.75, 179.2],
    [237, 161.6],
    [237, 242.5],
    [163.1, 290.35],
  ],
  [
    [256.5, 161.6],
    [283.55, 179.25],
    [283.55, 260.1],
    [256.5, 242.5],
  ],
  [
    [171.1, 308.15],
    [246.75, 259.05],
    [275.42, 277.7],
    [200, 326.85],
  ],
];
export function model() {
  const pts = (path) => path.map(([x, y]) => new Vector2((x - 200) / 150, (200 - y) / 150));
  const shape = new Shape(pts(outer));
  shape.holes = windows.map((arr) => new Path(pts(arr).reverse()));
  const geo = new ExtrudeGeometry(shape, {
    depth: 0.222,
    bevelEnabled: true,
    bevelOffset: -0.015,
    bevelSize: 0.023,
    bevelThickness: 0.023,
    bevelSegments: 7,
    steps: 1,
  });
  geo.center().scale(100, 100, 100);
  const g = toCreasedNormals(geo, 0.48).scale(0.01, 0.01, 0.01);
  const pos = g.getAttribute("position"),
    normals = g.getAttribute("normal");
  const vertices = [],
    indices = [],
    index = new Map();
  for (let i = 0; i < pos.count; i++) {
    const v = [pos.getX(i), pos.getY(i), pos.getZ(i), normals.getX(i), normals.getY(i), normals.getZ(i)].map(
      (x) => Math.round(x * 16000),
    );
    const key = v.join();
    if (!index.has(key)) {
      index.set(key, index.size);
      vertices.push(...v);
    }
    indices.push(index.get(key));
  }
  return {
    data: Buffer.from(new Int16Array(vertices).buffer).toString("base64"),
    indices: Buffer.from(new Uint16Array(indices).buffer).toString("base64"),
  };
}
