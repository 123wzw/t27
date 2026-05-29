import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';
import type { Point3D, PointColor } from '../../shared/types.js';
import { coordsToHash } from '../utils/hash.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

interface OriginalPoint {
  x: number;
  y: number;
  z: number;
  r: number;
  g: number;
  b: number;
}

class OriginalPointCloudStore {
  private points: OriginalPoint[] = [];
  private pointHashMap: Map<string, OriginalPoint> = new Map();
  private isLoaded: boolean = false;
  private plyFilePath: string = path.join(__dirname, '..', '..', 'public', 'models', 'pointcloud.ply');

  async load(): Promise<void> {
    if (this.isLoaded) return;

    try {
      const content = fs.readFileSync(this.plyFilePath, 'utf-8');
      const lines = content.split('\n');
      
      let headerEnd = false;
      let vertexCount = 0;
      let dataStartIndex = 0;

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();
        if (line.startsWith('element vertex')) {
          vertexCount = parseInt(line.split(' ')[2]);
        }
        if (line === 'end_header') {
          headerEnd = true;
          dataStartIndex = i + 1;
          break;
        }
      }

      if (!headerEnd) {
        throw new Error('Invalid PLY file: no end_header found');
      }

      this.points = [];
      this.pointHashMap.clear();

      for (let i = dataStartIndex; i < dataStartIndex + vertexCount && i < lines.length; i++) {
        const parts = lines[i].trim().split(/\s+/);
        if (parts.length >= 6) {
          const point: OriginalPoint = {
            x: parseFloat(parts[0]),
            y: parseFloat(parts[1]),
            z: parseFloat(parts[2]),
            r: parseInt(parts[3]),
            g: parseInt(parts[4]),
            b: parseInt(parts[5]),
          };
          
          this.points.push(point);
          const hash = coordsToHash(point.x, point.y, point.z);
          this.pointHashMap.set(hash, point);
        }
      }

      this.isLoaded = true;
      console.log(`Loaded ${this.points.length} original points from PLY`);
    } catch (error) {
      console.error('Error loading PLY file:', error);
      throw error;
    }
  }

  getPointCount(): number {
    return this.points.length;
  }

  getAllPoints(): OriginalPoint[] {
    return [...this.points];
  }

  getPointByHash(hash: string): OriginalPoint | undefined {
    return this.pointHashMap.get(hash);
  }

  getPointColor(point: Point3D): PointColor | undefined {
    const hash = coordsToHash(point.x, point.y, point.z);
    const original = this.pointHashMap.get(hash);
    if (original) {
      return { r: original.r, g: original.g, b: original.b };
    }
    return undefined;
  }

  isLoadedState(): boolean {
    return this.isLoaded;
  }

  clear(): void {
    this.points = [];
    this.pointHashMap.clear();
    this.isLoaded = false;
  }
}

export const originalPointCloudStore = new OriginalPointCloudStore();
