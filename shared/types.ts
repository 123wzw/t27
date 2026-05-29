export interface Point3D {
  x: number;
  y: number;
  z: number;
}

export interface PointColor {
  r: number;
  g: number;
  b: number;
}

export interface ColoredPoint {
  point: Point3D;
  color: PointColor;
}

export interface DeletePointsRequest {
  points: Point3D[];
  clientId: string;
  timestamp: number;
}

export interface ColorPointsRequest {
  coloredPoints: ColoredPoint[];
  clientId: string;
  timestamp: number;
}

export interface DeletePointsBroadcast {
  type: 'points_deleted';
  points: Point3D[];
  clientId: string;
  timestamp: number;
}

export interface ColorPointsBroadcast {
  type: 'points_colored';
  coloredPoints: ColoredPoint[];
  clientId: string;
  timestamp: number;
}

export interface SyncMessage {
  type: 'sync';
  deletedPoints: Point3D[];
  coloredPoints: ColoredPoint[];
}

export interface ConnectionAck {
  type: 'connection_ack';
  clientId: string;
  totalPoints: number;
  deletedCount: number;
  coloredCount: number;
}

export type WebSocketMessage = DeletePointsBroadcast | ColorPointsBroadcast | SyncMessage | ConnectionAck;

export type SelectionMode = 'box' | 'lasso';

export interface PointCloudState {
  totalPoints: number;
  visiblePoints: number;
  selectedIndices: Set<number>;
  deletedHashes: Set<string>;
  coloredHashes: Map<string, PointColor>;
  selectedColor: string;
  selectionMode: SelectionMode;
  isLoading: boolean;
  wsConnected: boolean;
  clientId: string;
}

export function hexToRgb(hex: string): PointColor {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  return result
    ? {
        r: parseInt(result[1], 16),
        g: parseInt(result[2], 16),
        b: parseInt(result[3], 16),
      }
    : { r: 255, g: 255, b: 255 };
}

export function rgbToHex(r: number, g: number, b: number): string {
  return (
    '#' +
    [r, g, b]
      .map((x) => {
        const hex = Math.round(x).toString(16);
        return hex.length === 1 ? '0' + hex : hex;
      })
      .join('')
  ).toUpperCase();
}
