import * as THREE from 'three';

export function isPointInPolygon(point: THREE.Vector2, polygon: THREE.Vector2[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x, yi = polygon[i].y;
    const xj = polygon[j].x, yj = polygon[j].y;
    
    if (((yi > point.y) !== (yj > point.y)) &&
        (point.x < (xj - xi) * (point.y - yi) / (yj - yi) + xi)) {
      inside = !inside;
    }
  }
  return inside;
}

export function isPointInRect(point: THREE.Vector2, rect: { start: THREE.Vector2; end: THREE.Vector2 }): boolean {
  const minX = Math.min(rect.start.x, rect.end.x);
  const maxX = Math.max(rect.start.x, rect.end.x);
  const minY = Math.min(rect.start.y, rect.end.y);
  const maxY = Math.max(rect.start.y, rect.end.y);
  
  return point.x >= minX && point.x <= maxX && point.y >= minY && point.y <= maxY;
}

export function normalizeScreenCoords(
  clientX: number,
  clientY: number,
  width: number,
  height: number
): THREE.Vector2 {
  return new THREE.Vector2(
    (clientX / width) * 2 - 1,
    -(clientY / height) * 2 + 1
  );
}
