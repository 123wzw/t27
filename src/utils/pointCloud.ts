import * as THREE from 'three';
import type { Point3D, PointColor } from '../../shared/types';
import { coordsToHash } from './hash';

export interface PointCloudData {
  positions: Float32Array;
  colors: Uint8Array;
  originalPositions: Float32Array;
  originalColors: Uint8Array;
  pointCount: number;
}

export function createPointCloudGeometry(data: PointCloudData): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(data.positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(data.colors, 3, true));
  geometry.computeBoundingSphere();
  return geometry;
}

export function createPointCloudMaterial(): THREE.PointsMaterial {
  return new THREE.PointsMaterial({
    size: 0.12,
    vertexColors: true,
    sizeAttenuation: true,
    transparent: false,
    opacity: 1.0,
    depthTest: true,
    depthWrite: true,
  });
}

export function getPointAtIndex(
  positions: Float32Array,
  index: number
): Point3D {
  const i = index * 3;
  return {
    x: positions[i],
    y: positions[i + 1],
    z: positions[i + 2],
  };
}

export function buildDeletedIndexMap(
  positions: Float32Array,
  deletedHashes: Set<string>
): Map<number, boolean> {
  const deletedIndices = new Map<number, boolean>();
  const pointCount = positions.length / 3;

  for (let i = 0; i < pointCount; i++) {
    const pi = i * 3;
    const hash = coordsToHash(
      positions[pi],
      positions[pi + 1],
      positions[pi + 2]
    );
    if (deletedHashes.has(hash)) {
      deletedIndices.set(i, true);
    }
  }

  return deletedIndices;
}

export function filterDeletedPoints(
  positions: Float32Array,
  colors: Uint8Array,
  deletedHashes: Set<string>
): { positions: Float32Array; colors: Uint8Array; visibleCount: number } {
  const pointCount = positions.length / 3;
  const visibleIndices: number[] = [];

  for (let i = 0; i < pointCount; i++) {
    const pi = i * 3;
    const hash = coordsToHash(
      positions[pi],
      positions[pi + 1],
      positions[pi + 2]
    );
    if (!deletedHashes.has(hash)) {
      visibleIndices.push(i);
    }
  }

  const newPositions = new Float32Array(visibleIndices.length * 3);
  const newColors = new Uint8Array(visibleIndices.length * 3);

  for (let i = 0; i < visibleIndices.length; i++) {
    const oldIdx = visibleIndices[i] * 3;
    const newIdx = i * 3;
    newPositions[newIdx] = positions[oldIdx];
    newPositions[newIdx + 1] = positions[oldIdx + 1];
    newPositions[newIdx + 2] = positions[oldIdx + 2];
    newColors[newIdx] = colors[oldIdx];
    newColors[newIdx + 1] = colors[oldIdx + 1];
    newColors[newIdx + 2] = colors[oldIdx + 2];
  }

  return {
    positions: newPositions,
    colors: newColors,
    visibleCount: visibleIndices.length,
  };
}

export function applyColorsToPoints(
  positions: Float32Array,
  colors: Uint8Array,
  coloredHashes: Map<string, PointColor>
): { positions: Float32Array; colors: Uint8Array; visibleCount: number } {
  const pointCount = positions.length / 3;
  const newColors = new Uint8Array(colors);

  for (let i = 0; i < pointCount; i++) {
    const pi = i * 3;
    const hash = coordsToHash(
      positions[pi],
      positions[pi + 1],
      positions[pi + 2]
    );

    const customColor = coloredHashes.get(hash);
    if (customColor) {
      newColors[pi] = customColor.r;
      newColors[pi + 1] = customColor.g;
      newColors[pi + 2] = customColor.b;
    }
  }

  return {
    positions,
    colors: newColors,
    visibleCount: pointCount,
  };
}
