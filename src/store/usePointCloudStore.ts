import { create } from 'zustand';
import type { SelectionMode, PointCloudState, Point3D, PointColor, ColoredPoint } from '../../shared/types';
import { pointToHash } from '../utils/hash';

interface PointCloudStore extends PointCloudState {
  setTotalPoints: (count: number) => void;
  setVisiblePoints: (count: number) => void;
  setSelectedIndices: (indices: Set<number>) => void;
  addSelectedIndices: (indices: Set<number>) => void;
  clearSelectedIndices: () => void;
  addDeletedPoints: (points: Point3D[]) => void;
  addDeletedHashes: (hashes: Set<string>) => void;
  addColoredPoints: (points: ColoredPoint[]) => void;
  addColoredHashes: (hashes: Map<string, PointColor>) => void;
  setSelectedColor: (color: string) => void;
  setSelectionMode: (mode: SelectionMode) => void;
  setIsLoading: (loading: boolean) => void;
  setWsConnected: (connected: boolean) => void;
  setClientId: (id: string) => void;
  reset: () => void;
}

export const usePointCloudStore = create<PointCloudStore>((set, get) => ({
  totalPoints: 0,
  visiblePoints: 0,
  selectedIndices: new Set<number>(),
  deletedHashes: new Set<string>(),
  coloredHashes: new Map<string, PointColor>(),
  selectedColor: '#FF5500',
  selectionMode: 'box',
  isLoading: true,
  wsConnected: false,
  clientId: '',

  setTotalPoints: (count) => set({ totalPoints: count }),
  setVisiblePoints: (count) => set({ visiblePoints: count }),
  
  setSelectedIndices: (indices) => set({ selectedIndices: new Set(indices) }),
  
  addSelectedIndices: (indices) => {
    const current = get().selectedIndices;
    const newSet = new Set(current);
    indices.forEach((i) => newSet.add(i));
    set({ selectedIndices: newSet });
  },
  
  clearSelectedIndices: () => set({ selectedIndices: new Set<number>() }),
  
  addDeletedPoints: (points) => {
    const current = get().deletedHashes;
    const newSet = new Set(current);
    points.forEach((p) => newSet.add(pointToHash(p)));
    set({ deletedHashes: newSet });
  },
  
  addDeletedHashes: (hashes) => {
    const current = get().deletedHashes;
    const newSet = new Set(current);
    hashes.forEach((h) => newSet.add(h));
    set({ deletedHashes: newSet });
  },
  
  addColoredPoints: (points) => {
    const current = get().coloredHashes;
    const newMap = new Map(current);
    points.forEach((cp) => {
      const hash = pointToHash(cp.point);
      newMap.set(hash, cp.color);
    });
    set({ coloredHashes: newMap });
  },
  
  addColoredHashes: (hashes) => {
    const current = get().coloredHashes;
    const newMap = new Map(current);
    hashes.forEach((color, hash) => newMap.set(hash, color));
    set({ coloredHashes: newMap });
  },
  
  setSelectedColor: (color) => set({ selectedColor: color }),
  
  setSelectionMode: (mode) => set({ selectionMode: mode }),
  setIsLoading: (loading) => set({ isLoading: loading }),
  setWsConnected: (connected) => set({ wsConnected: connected }),
  setClientId: (id) => set({ clientId: id }),
  
  reset: () => set({
    selectedIndices: new Set<number>(),
    isLoading: true,
  }),
}));
