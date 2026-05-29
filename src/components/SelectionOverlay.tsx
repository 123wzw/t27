import React from 'react';
import * as THREE from 'three';
import type { SelectionMode } from '../../shared/types';

interface SelectionOverlayProps {
  isSelecting: boolean;
  selectionMode: SelectionMode;
  startX: number;
  startY: number;
  currentX: number;
  currentY: number;
  lassoPoints: THREE.Vector2[];
}

export const SelectionOverlay: React.FC<SelectionOverlayProps> = ({
  isSelecting,
  selectionMode,
  startX,
  startY,
  currentX,
  currentY,
  lassoPoints,
}) => {
  if (!isSelecting) return null;

  if (selectionMode === 'box') {
    const left = Math.min(startX, currentX);
    const top = Math.min(startY, currentY);
    const width = Math.abs(currentX - startX);
    const height = Math.abs(currentY - startY);

    return (
      <div
      className="absolute inset-0 pointer-events-none"
      style={{ zIndex: 10 }}
    >
      <div
        className="absolute border-2 border-cyan-400 bg-cyan-400/20"
        style={{
          left,
          top,
          width,
          height,
        }}
      />
    </div>
    );
  }

  if (selectionMode === 'lasso' && lassoPoints.length > 1) {
    const pathData = lassoPoints
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`)
      .join(' ');

    return (
      <svg
        className="absolute inset-0 pointer-events-none"
        style={{ zIndex: 10 }}
      >
        <path
          d={pathData}
          fill="rgba(6, 182, 212, 0.2)"
          stroke="#06b6d4"
          strokeWidth={2}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  return null;
};
