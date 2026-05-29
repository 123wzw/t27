import { WebSocketServer, WebSocket } from 'ws';
import { v4 as uuidv4 } from 'uuid';
import type { 
  DeletePointsBroadcast, 
  ColorPointsBroadcast,
  ConnectionAck, 
  DeletePointsRequest, 
  ColorPointsRequest,
  Point3D,
  ColoredPoint
} from '../../shared/types.js';
import { deletedPointsStore } from '../store/deletedPoints.js';
import { coloredPointsStore } from '../store/coloredPoints.js';
import { pointToHash } from '../utils/hash.js';

const BATCH_INTERVAL = 100;
const MAX_BATCH_SIZE = 5000;
const MAX_QUEUE_SIZE = 50000;
const MAX_BUFFERED_AMOUNT = 1024 * 1024;

interface ClientInfo {
  id: string;
  ws: WebSocket;
  ip: string;
  connectedAt: Date;
  lastActive: Date;
  pendingCount: number;
}

interface PendingDeleteBroadcast {
  points: Map<string, Point3D>;
  clientId: string;
  timestamp: number;
}

interface PendingColorBroadcast {
  points: Map<string, ColoredPoint>;
  clientId: string;
  timestamp: number;
}

class WebSocketHandler {
  private wss: WebSocketServer | null = null;
  private clients: Map<string, ClientInfo> = new Map();
  private processedDeleteHashes: Set<string> = new Set();
  private processedColorHashes: Set<string> = new Set();
  
  private deleteBroadcastQueue: PendingDeleteBroadcast | null = null;
  private colorBroadcastQueue: PendingColorBroadcast | null = null;
  private deleteBroadcastTimer: NodeJS.Timeout | null = null;
  private colorBroadcastTimer: NodeJS.Timeout | null = null;
  private isBroadcasting: boolean = false;
  
  private messageQueue: Array<{ clientId: string; data: string }> = [];
  private processingQueue: boolean = false;

  initialize(server: any): void {
    this.wss = new WebSocketServer({ server, path: '/ws' });

    this.wss.on('connection', (ws: WebSocket, req: any) => {
      const clientId = uuidv4();
      const ip = req.socket.remoteAddress || 'unknown';

      const clientInfo: ClientInfo = {
        id: clientId,
        ws,
        ip,
        connectedAt: new Date(),
        lastActive: new Date(),
        pendingCount: 0,
      };

      this.clients.set(clientId, clientInfo);

      console.log(`Client connected: ${clientId} (${ip})`);
      console.log(`Total clients: ${this.clients.size}`);

      const ack: ConnectionAck = {
        type: 'connection_ack',
        clientId,
        totalPoints: deletedPointsStore.getTotalPoints(),
        deletedCount: deletedPointsStore.getCount(),
        coloredCount: coloredPointsStore.getCount(),
      };
      ws.send(JSON.stringify(ack));

      const syncMessage = {
        type: 'sync',
        deletedPoints: deletedPointsStore.getAllPoints(),
        coloredPoints: coloredPointsStore.getAllPoints(),
      };
      ws.send(JSON.stringify(syncMessage));

      ws.on('message', (data: string) => {
        clientInfo.lastActive = new Date();
        this.queueMessage(clientId, data.toString());
      });

      ws.on('close', () => {
        this.handleDisconnect(clientId);
      });

      ws.on('error', (error) => {
        console.error(`WebSocket error for client ${clientId}:`, error);
        this.handleDisconnect(clientId);
      });
    });

    console.log('WebSocket server initialized');
  }

  private queueMessage(clientId: string, data: string): void {
    if (this.messageQueue.length >= MAX_QUEUE_SIZE) {
      console.warn(`Message queue full (${MAX_QUEUE_SIZE}), dropping message from ${clientId}`);
      return;
    }
    
    this.messageQueue.push({ clientId, data });
    this.processMessageQueue();
  }

  private async processMessageQueue(): Promise<void> {
    if (this.processingQueue) return;
    this.processingQueue = true;

    try {
      while (this.messageQueue.length > 0) {
        const msg = this.messageQueue.shift();
        if (msg) {
          this.handleMessage(msg.clientId, msg.data);
        }
        
        if (this.messageQueue.length % 100 === 0) {
          await new Promise(resolve => setImmediate(resolve));
        }
      }
    } catch (error) {
      console.error('Error processing message queue:', error);
    } finally {
      this.processingQueue = false;
    }
  }

  private handleMessage(clientId: string, data: string): void {
    try {
      const message = JSON.parse(data);
      const client = this.clients.get(clientId);
      
      if (!client || client.ws.readyState !== WebSocket.OPEN) {
        return;
      }

      if (message.type === 'delete_points') {
        const request = message as DeletePointsRequest;
        this.handleDeletePoints(clientId, request);
      } else if (message.type === 'color_points') {
        const request = message as ColorPointsRequest;
        this.handleColorPoints(clientId, request);
      } else if (message.type === 'ping') {
        client.ws.send(JSON.stringify({ type: 'pong', timestamp: Date.now() }));
      }
    } catch (error) {
      console.error('Error handling WebSocket message:', error);
    }
  }

  private handleDeletePoints(clientId: string, request: DeletePointsRequest): void {
    const { points } = request;
    
    if (!points || points.length === 0) return;

    const newPoints: Point3D[] = [];
    
    for (const point of points) {
      const hash = pointToHash(point);
      if (!this.processedDeleteHashes.has(hash)) {
        this.processedDeleteHashes.add(hash);
        newPoints.push(point);
      }
    }

    if (newPoints.length === 0) {
      return;
    }

    const addedCount = deletedPointsStore.addPoints(newPoints);
    
    if (addedCount > 0) {
      console.log(`Client ${clientId} deleted ${addedCount} new points (${points.length} received)`);
      console.log(`Total deleted: ${deletedPointsStore.getCount()}, Queue: ${this.messageQueue.length}`);
      this.queueDeleteBroadcast(newPoints, clientId);
    }
  }

  private handleColorPoints(clientId: string, request: ColorPointsRequest): void {
    const { coloredPoints } = request;
    
    if (!coloredPoints || coloredPoints.length === 0) return;

    const newColoredPoints: ColoredPoint[] = [];
    
    for (const cp of coloredPoints) {
      const hash = pointToHash(cp.point);
      const uniqueHash = `${hash}_${cp.color.r}_${cp.color.g}_${cp.color.b}`;
      
      if (!this.processedColorHashes.has(uniqueHash)) {
        this.processedColorHashes.add(uniqueHash);
        newColoredPoints.push(cp);
      }
    }

    if (newColoredPoints.length === 0) {
      return;
    }

    const addedCount = coloredPointsStore.addPoints(newColoredPoints);
    
    if (addedCount > 0) {
      console.log(`Client ${clientId} colored ${addedCount} new points (${coloredPoints.length} received)`);
      console.log(`Total colored: ${coloredPointsStore.getCount()}, Queue: ${this.messageQueue.length}`);
      this.queueColorBroadcast(newColoredPoints, clientId);
    }
  }

  private queueDeleteBroadcast(points: Point3D[], sourceClientId: string): void {
    if (!this.deleteBroadcastQueue) {
      this.deleteBroadcastQueue = {
        points: new Map(),
        clientId: sourceClientId,
        timestamp: Date.now(),
      };
    }

    for (const point of points) {
      const hash = pointToHash(point);
      if (!this.deleteBroadcastQueue.points.has(hash)) {
        this.deleteBroadcastQueue.points.set(hash, point);
      }
    }

    if (this.deleteBroadcastQueue.points.size >= MAX_BATCH_SIZE) {
      this.flushDeleteBroadcast();
    } else if (!this.deleteBroadcastTimer) {
      this.deleteBroadcastTimer = setTimeout(() => {
        this.flushDeleteBroadcast();
      }, BATCH_INTERVAL);
    }
  }

  private queueColorBroadcast(points: ColoredPoint[], sourceClientId: string): void {
    if (!this.colorBroadcastQueue) {
      this.colorBroadcastQueue = {
        points: new Map(),
        clientId: sourceClientId,
        timestamp: Date.now(),
      };
    }

    for (const cp of points) {
      const hash = pointToHash(cp.point);
      const uniqueHash = `${hash}_${cp.color.r}_${cp.color.g}_${cp.color.b}`;
      if (!this.colorBroadcastQueue.points.has(uniqueHash)) {
        this.colorBroadcastQueue.points.set(uniqueHash, cp);
      }
    }

    if (this.colorBroadcastQueue.points.size >= MAX_BATCH_SIZE) {
      this.flushColorBroadcast();
    } else if (!this.colorBroadcastTimer) {
      this.colorBroadcastTimer = setTimeout(() => {
        this.flushColorBroadcast();
      }, BATCH_INTERVAL);
    }
  }

  private flushDeleteBroadcast(): void {
    if (this.isBroadcasting) return;
    if (!this.deleteBroadcastQueue || this.deleteBroadcastQueue.points.size === 0) {
      if (this.deleteBroadcastTimer) {
        clearTimeout(this.deleteBroadcastTimer);
        this.deleteBroadcastTimer = null;
      }
      return;
    }

    this.isBroadcasting = true;

    try {
      if (this.deleteBroadcastTimer) {
        clearTimeout(this.deleteBroadcastTimer);
        this.deleteBroadcastTimer = null;
      }

      const points = Array.from(this.deleteBroadcastQueue.points.values());
      const sourceClientId = this.deleteBroadcastQueue.clientId;

      const broadcast: DeletePointsBroadcast = {
        type: 'points_deleted',
        points,
        clientId: sourceClientId,
        timestamp: Date.now(),
      };

      const message = JSON.stringify(broadcast);
      console.log(`Broadcasting delete ${points.length} points to ${this.clients.size - 1} clients`);

      this.broadcast(message, sourceClientId);
      this.deleteBroadcastQueue = null;
    } catch (error) {
      console.error('Error flushing delete broadcast:', error);
    } finally {
      this.isBroadcasting = false;
    }
  }

  private flushColorBroadcast(): void {
    if (this.isBroadcasting) return;
    if (!this.colorBroadcastQueue || this.colorBroadcastQueue.points.size === 0) {
      if (this.colorBroadcastTimer) {
        clearTimeout(this.colorBroadcastTimer);
        this.colorBroadcastTimer = null;
      }
      return;
    }

    this.isBroadcasting = true;

    try {
      if (this.colorBroadcastTimer) {
        clearTimeout(this.colorBroadcastTimer);
        this.colorBroadcastTimer = null;
      }

      const coloredPoints = Array.from(this.colorBroadcastQueue.points.values());
      const sourceClientId = this.colorBroadcastQueue.clientId;

      const broadcast: ColorPointsBroadcast = {
        type: 'points_colored',
        coloredPoints,
        clientId: sourceClientId,
        timestamp: Date.now(),
      };

      const message = JSON.stringify(broadcast);
      console.log(`Broadcasting color ${coloredPoints.length} points to ${this.clients.size - 1} clients`);

      this.broadcast(message, sourceClientId);
      this.colorBroadcastQueue = null;
    } catch (error) {
      console.error('Error flushing color broadcast:', error);
    } finally {
      this.isBroadcasting = false;
    }
  }

  private handleDisconnect(clientId: string): void {
    const client = this.clients.get(clientId);
    if (client) {
      client.ws.close();
      this.clients.delete(clientId);
      console.log(`Client disconnected: ${clientId}`);
      console.log(`Total clients: ${this.clients.size}`);
    }
  }

  broadcast(message: string, excludeClientId?: string): void {
    const slowClients: string[] = [];
    
    this.clients.forEach((client, id) => {
      if (id === excludeClientId) return;
      if (client.ws.readyState !== WebSocket.OPEN) return;

      if (client.ws.bufferedAmount > MAX_BUFFERED_AMOUNT) {
        slowClients.push(id);
        return;
      }

      try {
        client.ws.send(message);
        client.pendingCount++;
      } catch (error) {
        console.error(`Error broadcasting to client ${id}:`, error);
        this.handleDisconnect(id);
      }
    });

    if (slowClients.length > 0) {
      console.warn(`Disconnecting ${slowClients.length} slow clients:`, slowClients);
      slowClients.forEach(id => this.handleDisconnect(id));
    }
  }

  sendToClient(clientId: string, message: string): boolean {
    const client = this.clients.get(clientId);
    if (client && client.ws.readyState === WebSocket.OPEN) {
      try {
        if (client.ws.bufferedAmount > MAX_BUFFERED_AMOUNT) {
          console.warn(`Client ${clientId} buffer full, dropping message`);
          return false;
        }
        client.ws.send(message);
        return true;
      } catch (error) {
        console.error(`Error sending to client ${clientId}:`, error);
        return false;
      }
    }
    return false;
  }

  getClientCount(): number {
    return this.clients.size;
  }

  getQueueStats(): { 
    messageQueue: number; 
    deletePending: number; 
    colorPending: number;
    processedDelete: number;
    processedColor: number;
  } {
    return {
      messageQueue: this.messageQueue.length,
      deletePending: this.deleteBroadcastQueue?.points.size || 0,
      colorPending: this.colorBroadcastQueue?.points.size || 0,
      processedDelete: this.processedDeleteHashes.size,
      processedColor: this.processedColorHashes.size,
    };
  }

  close(): void {
    if (this.deleteBroadcastTimer) clearTimeout(this.deleteBroadcastTimer);
    if (this.colorBroadcastTimer) clearTimeout(this.colorBroadcastTimer);

    if (this.deleteBroadcastQueue && this.deleteBroadcastQueue.points.size > 0) {
      this.flushDeleteBroadcast();
    }
    if (this.colorBroadcastQueue && this.colorBroadcastQueue.points.size > 0) {
      this.flushColorBroadcast();
    }

    this.clients.forEach((client) => client.ws.close());
    this.clients.clear();
    this.wss?.close();
  }
}

export const wsHandler = new WebSocketHandler();
