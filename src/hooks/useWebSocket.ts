import { useEffect, useRef, useCallback } from 'react';
import type { 
  Point3D, 
  PointColor,
  ColoredPoint,
  DeletePointsBroadcast, 
  ColorPointsBroadcast,
  ConnectionAck, 
  SyncMessage 
} from '../../shared/types';
import { usePointCloudStore } from '../store/usePointCloudStore';
import { pointToHash } from '../utils/hash';

interface UseWebSocketOptions {
  onPointsDeleted?: (points: Point3D[], clientId: string) => void;
  onPointsColored?: (coloredPoints: ColoredPoint[], clientId: string) => void;
  onSync?: (deletedPoints: Point3D[], coloredPoints: ColoredPoint[]) => void;
}

const BATCH_INTERVAL = 200;
const MAX_BATCH_SIZE = 2000;

export function useWebSocket(options: UseWebSocketOptions = {}) {
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<number | null>(null);
  const clientIdRef = useRef<string>('');
  const optionsRef = useRef(options);
  const isConnectedRef = useRef(false);
  
  const pendingDeleteRef = useRef<Map<string, Point3D>>(new Map());
  const pendingColorRef = useRef<Map<string, ColoredPoint>>(new Map());
  const flushDeleteTimerRef = useRef<number | null>(null);
  const flushColorTimerRef = useRef<number | null>(null);
  const isFlushingRef = useRef(false);
  
  const { 
    setWsConnected, 
    setClientId, 
    addDeletedHashes,
    addColoredPoints,
  } = usePointCloudStore();

  useEffect(() => {
    optionsRef.current = options;
  }, [options]);

  const flushPendingDelete = useCallback(() => {
    if (isFlushingRef.current) return;
    if (pendingDeleteRef.current.size === 0) return;
    if (wsRef.current?.readyState !== WebSocket.OPEN) return;

    isFlushingRef.current = true;

    try {
      const points = Array.from(pendingDeleteRef.current.values());
      
      if (points.length > 0) {
        const message = {
          type: 'delete_points',
          points,
          clientId: clientIdRef.current,
          timestamp: Date.now(),
        };
        
        wsRef.current.send(JSON.stringify(message));
        console.log(`Sent delete ${points.length} points in batch`);
      }
      
      pendingDeleteRef.current.clear();
    } catch (e) {
      console.error('Error flushing pending delete:', e);
    } finally {
      isFlushingRef.current = false;
    }
  }, []);

  const flushPendingColor = useCallback(() => {
    if (isFlushingRef.current) return;
    if (pendingColorRef.current.size === 0) return;
    if (wsRef.current?.readyState !== WebSocket.OPEN) return;

    isFlushingRef.current = true;

    try {
      const coloredPoints = Array.from(pendingColorRef.current.values());
      
      if (coloredPoints.length > 0) {
        const message = {
          type: 'color_points',
          coloredPoints,
          clientId: clientIdRef.current,
          timestamp: Date.now(),
        };
        
        wsRef.current.send(JSON.stringify(message));
        console.log(`Sent color ${coloredPoints.length} points in batch`);
      }
      
      pendingColorRef.current.clear();
    } catch (e) {
      console.error('Error flushing pending color:', e);
    } finally {
      isFlushingRef.current = false;
    }
  }, []);

  const scheduleDeleteFlush = useCallback(() => {
    if (flushDeleteTimerRef.current !== null) {
      clearTimeout(flushDeleteTimerRef.current);
    }

    if (pendingDeleteRef.current.size >= MAX_BATCH_SIZE) {
      flushPendingDelete();
    } else {
      flushDeleteTimerRef.current = window.setTimeout(() => {
        flushPendingDelete();
        flushDeleteTimerRef.current = null;
      }, BATCH_INTERVAL);
    }
  }, [flushPendingDelete]);

  const scheduleColorFlush = useCallback(() => {
    if (flushColorTimerRef.current !== null) {
      clearTimeout(flushColorTimerRef.current);
    }

    if (pendingColorRef.current.size >= MAX_BATCH_SIZE) {
      flushPendingColor();
    } else {
      flushColorTimerRef.current = window.setTimeout(() => {
        flushPendingColor();
        flushColorTimerRef.current = null;
      }, BATCH_INTERVAL);
    }
  }, [flushPendingColor]);

  const connect = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN || 
        wsRef.current?.readyState === WebSocket.CONNECTING) {
      return;
    }

    const isDev = import.meta.env.DEV;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const host = isDev ? 'localhost:3001' : window.location.host;
    const wsUrl = `${protocol}//${host}/ws`;
    
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      console.log('WebSocket connected');
      isConnectedRef.current = true;
      setWsConnected(true);
      
      if (pendingDeleteRef.current.size > 0) {
        scheduleDeleteFlush();
      }
      if (pendingColorRef.current.size > 0) {
        scheduleColorFlush();
      }
    };

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        
        if (data.type === 'connection_ack') {
          const ack = data as ConnectionAck;
          setClientId(ack.clientId);
          clientIdRef.current = ack.clientId;
          console.log('Received client ID:', ack.clientId);
        } else if (data.type === 'points_deleted') {
          const broadcast = data as DeletePointsBroadcast;
          if (broadcast.clientId !== clientIdRef.current) {
            console.log(`Received ${broadcast.points.length} deleted points from another client`);
            const hashes = new Set(broadcast.points.map(p => pointToHash(p)));
            addDeletedHashes(hashes);
            optionsRef.current.onPointsDeleted?.(broadcast.points, broadcast.clientId);
          }
        } else if (data.type === 'points_colored') {
          const broadcast = data as ColorPointsBroadcast;
          if (broadcast.clientId !== clientIdRef.current) {
            console.log(`Received ${broadcast.coloredPoints.length} colored points from another client`);
            addColoredPoints(broadcast.coloredPoints);
            optionsRef.current.onPointsColored?.(broadcast.coloredPoints, broadcast.clientId);
          }
        } else if (data.type === 'sync') {
          const sync = data as SyncMessage;
          console.log(`Received sync: ${sync.deletedPoints.length} deleted, ${sync.coloredPoints?.length || 0} colored`);
          if (sync.deletedPoints.length > 0) {
            const hashes = new Set(sync.deletedPoints.map(p => pointToHash(p)));
            addDeletedHashes(hashes);
          }
          if (sync.coloredPoints && sync.coloredPoints.length > 0) {
            addColoredPoints(sync.coloredPoints);
          }
          optionsRef.current.onSync?.(sync.deletedPoints, sync.coloredPoints || []);
        }
      } catch (e) {
        console.error('Error parsing WebSocket message:', e);
      }
    };

    ws.onclose = () => {
      console.log('WebSocket disconnected');
      isConnectedRef.current = false;
      setWsConnected(false);
      
      if (flushDeleteTimerRef.current) {
        clearTimeout(flushDeleteTimerRef.current);
        flushDeleteTimerRef.current = null;
      }
      if (flushColorTimerRef.current) {
        clearTimeout(flushColorTimerRef.current);
        flushColorTimerRef.current = null;
      }
      
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
      reconnectTimeoutRef.current = window.setTimeout(() => {
        console.log('Reconnecting...');
        connect();
      }, 3000);
    };

    ws.onerror = (error) => {
      console.error('WebSocket error:', error);
    };
  }, [setWsConnected, setClientId, addDeletedHashes, addColoredPoints, scheduleDeleteFlush, scheduleColorFlush]);

  const sendDeletePoints = useCallback((points: Point3D[]) => {
    if (points.length === 0) return;

    points.forEach((point) => {
      const hash = pointToHash(point);
      if (!pendingDeleteRef.current.has(hash)) {
        pendingDeleteRef.current.set(hash, point);
      }
    });

    console.log(`Queued delete ${points.length} points (pending: ${pendingDeleteRef.current.size})`);

    if (isConnectedRef.current) {
      scheduleDeleteFlush();
    } else {
      console.warn('WebSocket not connected, points queued for later');
    }
  }, [scheduleDeleteFlush]);

  const sendColorPoints = useCallback((coloredPoints: ColoredPoint[]) => {
    if (coloredPoints.length === 0) return;

    coloredPoints.forEach((cp) => {
      const hash = pointToHash(cp.point);
      const uniqueKey = `${hash}_${cp.color.r}_${cp.color.g}_${cp.color.b}`;
      if (!pendingColorRef.current.has(uniqueKey)) {
        pendingColorRef.current.set(uniqueKey, cp);
      }
    });

    console.log(`Queued color ${coloredPoints.length} points (pending: ${pendingColorRef.current.size})`);

    if (isConnectedRef.current) {
      scheduleColorFlush();
    } else {
      console.warn('WebSocket not connected, colored points queued for later');
    }
  }, [scheduleColorFlush]);

  const disconnect = useCallback(() => {
    if (flushDeleteTimerRef.current) {
      clearTimeout(flushDeleteTimerRef.current);
      flushDeleteTimerRef.current = null;
    }
    if (flushColorTimerRef.current) {
      clearTimeout(flushColorTimerRef.current);
      flushColorTimerRef.current = null;
    }
    
    if (pendingDeleteRef.current.size > 0 && wsRef.current?.readyState === WebSocket.OPEN) {
      flushPendingDelete();
    }
    if (pendingColorRef.current.size > 0 && wsRef.current?.readyState === WebSocket.OPEN) {
      flushPendingColor();
    }
    
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
    }
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
  }, [flushPendingDelete, flushPendingColor]);

  useEffect(() => {
    connect();
    return () => {
      disconnect();
    };
  }, [connect, disconnect]);

  return {
    sendDeletePoints,
    sendColorPoints,
    isConnected: usePointCloudStore(state => state.wsConnected),
    pendingDeleteCount: pendingDeleteRef.current.size,
    pendingColorCount: pendingColorRef.current.size,
  };
}
