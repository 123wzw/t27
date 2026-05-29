import type { Point3D, PointColor, ColoredPoint } from '../../shared/types.js';
import { pointToHash, hashToPoint } from '../utils/hash.js';

class ColoredPointsStore {
  private coloredPoints: Map<string, PointColor> = new Map();
  private coloredPointsList: ColoredPoint[] = [];

  addPoints(coloredPoints: ColoredPoint[]): number {
    let addedCount = 0;
    coloredPoints.forEach((cp) => {
      const hash = pointToHash(cp.point);
      const existingColor = this.coloredPoints.get(hash);
      
      if (!existingColor || 
          existingColor.r !== cp.color.r || 
          existingColor.g !== cp.color.g || 
          existingColor.b !== cp.color.b) {
        this.coloredPoints.set(hash, cp.color);
        this.coloredPointsList.push(cp);
        addedCount++;
      }
    });
    return addedCount;
  }

  addPoint(point: Point3D, color: PointColor): boolean {
    const hash = pointToHash(point);
    const existingColor = this.coloredPoints.get(hash);
    
    if (!existingColor || 
        existingColor.r !== color.r || 
        existingColor.g !== color.g || 
        existingColor.b !== color.b) {
      this.coloredPoints.set(hash, color);
      this.coloredPointsList.push({ point, color });
      return true;
    }
    return false;
  }

  getAllPoints(): ColoredPoint[] {
    return [...this.coloredPointsList];
  }

  getColor(point: Point3D): PointColor | undefined {
    const hash = pointToHash(point);
    return this.coloredPoints.get(hash);
  }

  getColorByHash(hash: string): PointColor | undefined {
    return this.coloredPoints.get(hash);
  }

  getAllColors(): Map<string, PointColor> {
    return new Map(this.coloredPoints);
  }

  getCount(): number {
    return this.coloredPoints.size;
  }

  isColored(point: Point3D): boolean {
    const hash = pointToHash(point);
    return this.coloredPoints.has(hash);
  }

  clear(): void {
    this.coloredPoints.clear();
    this.coloredPointsList = [];
  }
}

export const coloredPointsStore = new ColoredPointsStore();
