import { useRef, useCallback, useEffect } from 'react';
import * as THREE from 'three';
import type { SelectionMode } from '../../shared/types';
import { usePointCloudStore } from '../store/usePointCloudStore';
import { isPointInRect, isPointInPolygon, normalizeScreenCoords } from '../utils/geometry';

interface UsePointSelectionOptions {
  containerRef: React.RefObject<HTMLDivElement>;
  camera: THREE.PerspectiveCamera | null;
  positions: Float32Array | null;
  onSelectionStart?: () => void;
  onSelectionEnd?: (selectedCount: number) => void;
}

interface SelectionState {
  isSelecting: boolean;
  startX: number;
  startY: number;
  currentX: number;
  currentY: number;
  lassoPoints: THREE.Vector2[];
}

export function usePointSelection(options: UsePointSelectionOptions) {
  const { containerRef, camera, positions, onSelectionStart, onSelectionEnd } = options;
  const { selectionMode, setSelectedIndices, clearSelectedIndices } = usePointCloudStore();
  
  const selectionStateRef = useRef<SelectionState>({
    isSelecting: false,
    startX: 0,
    startY: 0,
    currentX: 0,
    currentY: 0,
    lassoPoints: [],
  });

  const selectPointsInFrustum = useCallback((
    checkFn: (screenPoint: THREE.Vector2) => boolean
  ): Set<number> => {
    if (!camera || !positions) return new Set();

    const selected = new Set<number>();
    const pointCount = positions.length / 3;
    const width = containerRef.current?.clientWidth || window.innerWidth;
    const height = containerRef.current?.clientHeight || window.innerHeight;

    const tempVector = new THREE.Vector3();
    const screenPoint = new THREE.Vector2();

    for (let i = 0; i < pointCount; i++) {
      const pi = i * 3;
      tempVector.set(
        positions[pi],
        positions[pi + 1],
        positions[pi + 2]
      );

      tempVector.project(camera);
      screenPoint.set(tempVector.x, tempVector.y);

      if (checkFn(screenPoint)) {
        selected.add(i);
      }
    }

    return selected;
  }, [camera, positions, containerRef]);

  const handleSelectionStart = useCallback((clientX: number, clientY: number) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;

    const x = clientX - rect.left;
    const y = clientY - rect.top;

    selectionStateRef.current = {
      isSelecting: true,
      startX: x,
      startY: y,
      currentX: x,
      currentY: y,
      lassoPoints: selectionMode === 'lasso' 
        ? [new THREE.Vector2(x, y)] 
        : [],
    };

    onSelectionStart?.();
  }, [containerRef, selectionMode, onSelectionStart]);

  const handleSelectionMove = useCallback((clientX: number, clientY: number) => {
    if (!selectionStateRef.current.isSelecting) return;

    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;

    const x = clientX - rect.left;
    const y = clientY - rect.top;

    selectionStateRef.current.currentX = x;
    selectionStateRef.current.currentY = y;

    if (selectionMode === 'lasso') {
      selectionStateRef.current.lassoPoints.push(new THREE.Vector2(x, y));
    }
  }, [containerRef, selectionMode]);

  const handleSelectionEnd = useCallback(() => {
    if (!selectionStateRef.current.isSelecting) return;

    const state = selectionStateRef.current;
    const width = containerRef.current?.clientWidth || window.innerWidth;
    const height = containerRef.current?.clientHeight || window.innerHeight;

    let selected = new Set<number>();

    if (selectionMode === 'box') {
      const start = normalizeScreenCoords(state.startX, state.startY, width, height);
      const end = normalizeScreenCoords(state.currentX, state.currentY, width, height);
      const rect = { start, end };

      const minDist = Math.abs(end.x - start.x) * width / 2 + Math.abs(end.y - start.y) * height / 2;
      if (minDist > 5) {
        selected = selectPointsInFrustum((point) => isPointInRect(point, rect));
      }
    } else if (selectionMode === 'lasso' && state.lassoPoints.length > 2) {
      const normalizedPoints = state.lassoPoints.map(
        p => normalizeScreenCoords(p.x, p.y, width, height)
      );
      selected = selectPointsInFrustum((point) => isPointInPolygon(point, normalizedPoints));
    }

    if (selected.size > 0) {
      setSelectedIndices(selected);
      onSelectionEnd?.(selected.size);
    } else {
      clearSelectedIndices();
      onSelectionEnd?.(0);
    }

    selectionStateRef.current.isSelecting = false;
    selectionStateRef.current.lassoPoints = [];
  }, [selectionMode, containerRef, selectPointsInFrustum, setSelectedIndices, clearSelectedIndices, onSelectionEnd]);

  const cancelSelection = useCallback(() => {
    selectionStateRef.current.isSelecting = false;
    selectionStateRef.current.lassoPoints = [];
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const handleMouseDown = (e: MouseEvent) => {
      if (e.button === 0 && (e.ctrlKey || e.metaKey || selectionMode === 'lasso')) {
        e.preventDefault();
        handleSelectionStart(e.clientX, e.clientY);
      }
    };

    const handleMouseMove = (e: MouseEvent) => {
      if (selectionStateRef.current.isSelecting) {
        e.preventDefault();
        handleSelectionMove(e.clientX, e.clientY);
      }
    };

    const handleMouseUp = (e: MouseEvent) => {
      if (selectionStateRef.current.isSelecting) {
        e.preventDefault();
        handleSelectionEnd();
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        cancelSelection();
        clearSelectedIndices();
      }
    };

    container.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      container.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [containerRef, selectionMode, handleSelectionStart, handleSelectionMove, handleSelectionEnd, cancelSelection, clearSelectedIndices]);

  return {
    selectionStateRef,
    isSelecting: selectionStateRef.current.isSelecting,
  };
}
