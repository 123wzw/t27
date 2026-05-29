import type { Point3D } from '../../shared/types.js';

export function pointToHash(point: Point3D, precision: number = 3): string {
  const x = point.x.toFixed(precision);
  const y = point.y.toFixed(precision);
  const z = point.z.toFixed(precision);
  return `${x},${y},${z}`;
}

export function coordsToHash(x: number, y: number, z: number, precision: number = 3): string {
  return `${x.toFixed(precision)},${y.toFixed(precision)},${z.toFixed(precision)}`;
}

export function hashToPoint(hash: string): Point3D {
  const [x, y, z] = hash.split(',').map(Number);
  return { x, y, z };
}
