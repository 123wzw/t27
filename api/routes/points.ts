import express, { type Request, type Response } from 'express';
import { deletedPointsStore } from '../store/deletedPoints.js';
import { coloredPointsStore } from '../store/coloredPoints.js';
import { originalPointCloudStore } from '../store/originalPointCloud.js';
import { wsHandler } from '../websocket/handler.js';
import { pointToHash, coordsToHash } from '../utils/hash.js';
import type { DeletePointsRequest, Point3D, PointColor, ColoredPoint } from '../../shared/types.js';

const router = express.Router();

router.get('/deleted-points', (req: Request, res: Response) => {
  const deletedPoints = deletedPointsStore.getAllPoints();
  res.json({
    success: true,
    deletedPoints,
    count: deletedPoints.length,
    totalPoints: deletedPointsStore.getTotalPoints(),
  });
});

router.post('/delete-points', (req: Request, res: Response) => {
  try {
    const { points, clientId } = req.body as DeletePointsRequest;

    if (!points || !Array.isArray(points) || points.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'Invalid points data',
      });
    }

    const validPoints = points.filter(
      (p: Point3D) =>
        typeof p.x === 'number' &&
        typeof p.y === 'number' &&
        typeof p.z === 'number'
    );

    if (validPoints.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'No valid points provided',
      });
    }

    const addedCount = deletedPointsStore.addPoints(validPoints);

    if (addedCount > 0) {
      const broadcastMessage = {
        type: 'points_deleted',
        points: validPoints,
        clientId: clientId || 'http-api',
        timestamp: Date.now(),
      };

      wsHandler.broadcast(JSON.stringify(broadcastMessage), clientId);

      console.log(`HTTP API: ${addedCount} points deleted by ${clientId || 'unknown'}`);
    }

    res.json({
      success: true,
      count: addedCount,
      totalDeleted: deletedPointsStore.getCount(),
    });
  } catch (error) {
    console.error('Error in /delete-points:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error',
    });
  }
});

router.get('/pointcloud/info', (req: Request, res: Response) => {
  res.json({
    success: true,
    totalPoints: deletedPointsStore.getTotalPoints(),
    deletedPoints: deletedPointsStore.getCount(),
    visiblePoints: deletedPointsStore.getTotalPoints() - deletedPointsStore.getCount(),
    connectedClients: wsHandler.getClientCount(),
    queueStats: wsHandler.getQueueStats(),
  });
});

router.get('/colored-points', (req: Request, res: Response) => {
  const coloredPoints = coloredPointsStore.getAllPoints();
  res.json({
    success: true,
    coloredPoints,
    count: coloredPoints.length,
  });
});

router.delete('/deleted-points', (req: Request, res: Response) => {
  deletedPointsStore.clear();
  coloredPointsStore.clear();
  console.log('All deleted and colored points cleared');
  
  const broadcastMessage = {
    type: 'sync',
    deletedPoints: [],
    coloredPoints: [],
  };
  wsHandler.broadcast(JSON.stringify(broadcastMessage));

  res.json({
    success: true,
    message: 'All deleted and colored points cleared',
  });
});

router.get('/export/ply', async (req: Request, res: Response) => {
  try {
    if (!originalPointCloudStore.isLoadedState()) {
      await originalPointCloudStore.load();
    }

    const originalPoints = originalPointCloudStore.getAllPoints();
    const deletedHashes = deletedPointsStore.getAllHashes();
    const coloredMap = coloredPointsStore.getAllColors();

    const visiblePoints: Array<{ x: number; y: number; z: number; r: number; g: number; b: number }> = [];

    for (const point of originalPoints) {
      const hash = coordsToHash(point.x, point.y, point.z);
      
      if (deletedHashes.has(hash)) continue;

      const customColor = coloredMap.get(hash);
      if (customColor) {
        visiblePoints.push({
          x: point.x,
          y: point.y,
          z: point.z,
          r: customColor.r,
          g: customColor.g,
          b: customColor.b,
        });
      } else {
        visiblePoints.push({
          x: point.x,
          y: point.y,
          z: point.z,
          r: point.r,
          g: point.g,
          b: point.b,
        });
      }
    }

    const header = [
      'ply',
      'format ascii 1.0',
      `element vertex ${visiblePoints.length}`,
      'property float x',
      'property float y',
      'property float z',
      'property uchar red',
      'property uchar green',
      'property uchar blue',
      'end_header',
    ].join('\n');

    const lines: string[] = [header];
    for (const p of visiblePoints) {
      lines.push(`${p.x.toFixed(6)} ${p.y.toFixed(6)} ${p.z.toFixed(6)} ${p.r} ${p.g} ${p.b}`);
    }

    const content = lines.join('\n');
    const filename = `pointcloud_${new Date().toISOString().replace(/[:.]/g, '-')}.ply`;

    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', Buffer.byteLength(content));
    
    console.log(`Exporting PLY: ${visiblePoints.length} points, ${(Buffer.byteLength(content) / 1024 / 1024).toFixed(2)} MB`);
    
    res.send(content);
  } catch (error) {
    console.error('Error exporting PLY:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to export PLY file',
    });
  }
});

router.post('/color-points', (req: Request, res: Response) => {
  try {
    const { coloredPoints, clientId } = req.body as { coloredPoints: ColoredPoint[]; clientId: string };

    if (!coloredPoints || !Array.isArray(coloredPoints) || coloredPoints.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'Invalid colored points data',
      });
    }

    const validPoints = coloredPoints.filter(
      (cp) =>
        cp.point &&
        typeof cp.point.x === 'number' &&
        typeof cp.point.y === 'number' &&
        typeof cp.point.z === 'number' &&
        cp.color &&
        typeof cp.color.r === 'number' &&
        typeof cp.color.g === 'number' &&
        typeof cp.color.b === 'number'
    );

    if (validPoints.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'No valid colored points provided',
      });
    }

    const addedCount = coloredPointsStore.addPoints(validPoints);

    if (addedCount > 0) {
      const broadcastMessage = {
        type: 'points_colored',
        coloredPoints: validPoints,
        clientId: clientId || 'http-api',
        timestamp: Date.now(),
      };

      wsHandler.broadcast(JSON.stringify(broadcastMessage), clientId);
      console.log(`HTTP API: ${addedCount} points colored by ${clientId || 'unknown'}`);
    }

    res.json({
      success: true,
      count: addedCount,
      totalColored: coloredPointsStore.getCount(),
    });
  } catch (error) {
    console.error('Error in /color-points:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error',
    });
  }
});

export default router;
