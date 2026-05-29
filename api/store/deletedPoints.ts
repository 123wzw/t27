import type { Point3D } from '../../shared/types.js';
import { pointToHash, hashToPoint } from '../utils/hash.js';

class DeletedPointsStore {
  private deletedHashes: Set<string> = new Set();
  private deletedPoints: Point3D[] = [];
  private totalPointsCount: number = 780000;

  addPoints(points: Point3D[]): number {
    let addedCount = 0;
    points.forEach((point) => {
      const hash = pointToHash(point);
      if (!this.deletedHashes.has(hash)) {
        this.deletedHashes.add(hash);
        this.deletedPoints.push(point);
        addedCount++;
      }
    });
    return addedCount;
  }

  addHashes(hashes: string[]): number {
    let addedCount = 0;
    hashes.forEach((hash) => {
      if (!this.deletedHashes.has(hash)) {
        this.deletedHashes.add(hash);
        this.deletedPoints.push(hashToPoint(hash));
        addedCount++;
      }
    });
    return addedCount;
  }

  getAllPoints(): Point3D[] {
    return [...this.deletedPoints];
  }

  getAllHashes(): Set<string> {
    return new Set(this.deletedHashes);
  }

  getCount(): number {
    return this.deletedHashes.size;
  }

  getTotalPoints(): number {
    return this.totalPointsCount;
  }

  isDeleted(point: Point3D): boolean {
    return this.deletedHashes.has(pointToHash(point));
  }

  clear(): void {
    this.deletedHashes.clear();
    this.deletedPoints = [];
  }
}

export const deletedPointsStore = new DeletedPointsStore();
