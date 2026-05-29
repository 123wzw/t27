import React, { useRef, useCallback, useEffect, useState } from 'react';
import { useThreeScene } from '../hooks/useThreeScene';
import { usePointSelection } from '../hooks/usePointSelection';
import { useWebSocket } from '../hooks/useWebSocket';
import { SelectionOverlay } from './SelectionOverlay';
import { Toolbar } from './Toolbar';
import { StatusBar } from './StatusBar';
import { usePointCloudStore } from '../store/usePointCloudStore';
import type { Point3D, ColoredPoint } from '../../shared/types';

export const PointCloudViewer: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const { clearSelectedIndices, selectedIndices, selectionMode } = usePointCloudStore();
  const [isExporting, setIsExporting] = useState(false);

  const handlePointsDeletedExternal = useCallback((points: Point3D[]) => {
    console.log(`Received external delete for ${points.length} points`);
  }, []);

  const handlePointsColoredExternal = useCallback((coloredPoints: ColoredPoint[]) => {
    console.log(`Received external color for ${coloredPoints.length} points`);
  }, []);

  const { 
    camera, 
    positions, 
    isReady, 
    deleteSelectedPoints, 
    colorSelectedPoints,
    resetCamera,
    handleExternalDelete,
    handleExternalColor,
  } = useThreeScene({
    containerRef,
    onPointsDeleted: () => {},
    onPointsColored: () => {},
  });

  const { sendDeletePoints, sendColorPoints } = useWebSocket({
    onPointsDeleted: handlePointsDeletedExternal,
    onPointsColored: handlePointsColoredExternal,
  });

  const { selectionStateRef } = usePointSelection({
    containerRef,
    camera,
    positions,
  });

  const [renderTick, setRenderTick] = useState(0);

  useEffect(() => {
    let rafId: number;
    const loop = () => {
      setRenderTick(t => t + 1);
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const handleDeleteSelected = useCallback(() => {
    if (selectedIndices.size === 0) return;

    const deletedPoints = deleteSelectedPoints();
    if (deletedPoints.length > 0) {
      sendDeletePoints(deletedPoints);
      clearSelectedIndices();
    }
  }, [selectedIndices, deleteSelectedPoints, sendDeletePoints, clearSelectedIndices]);

  const handleColorSelected = useCallback(() => {
    if (selectedIndices.size === 0) return;

    const coloredPoints = colorSelectedPoints();
    if (coloredPoints.length > 0) {
      sendColorPoints(coloredPoints);
    }
  }, [selectedIndices, colorSelectedPoints, sendColorPoints]);

  const handleExport = useCallback(async () => {
    if (isExporting) return;
    setIsExporting(true);
    try {
      const response = await fetch('/api/export/ply', {
        method: 'GET',
      });
      if (!response.ok) {
        throw new Error(`Export failed: ${response.status}`);
      }
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      a.download = `pointcloud_colored_${timestamp}.ply`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Export failed:', error);
      alert('导出失败，请稍后重试');
    } finally {
      setIsExporting(false);
    }
  }, [isExporting]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        handleDeleteSelected();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleDeleteSelected]);

  const selState = selectionStateRef.current;

  return (
    <div className="relative w-full h-screen overflow-hidden bg-slate-950">
      <div 
        ref={containerRef} 
        className="absolute inset-0"
        style={{ cursor: selectedIndices.size > 0 ? 'pointer' : 'grab' }}
      />
      
      <SelectionOverlay
        isSelecting={selState.isSelecting}
        selectionMode={selectionMode}
        startX={selState.startX}
        startY={selState.startY}
        currentX={selState.currentX}
        currentY={selState.currentY}
        lassoPoints={selState.lassoPoints}
      />

      <Toolbar
        onResetCamera={resetCamera}
        onDeleteSelected={handleDeleteSelected}
        onColorSelected={handleColorSelected}
        onExport={handleExport}
        hasSelection={selectedIndices.size > 0}
        isExporting={isExporting}
      />

      <StatusBar />

      <div className="absolute top-4 right-4 z-20 max-w-xs">
        <div className="p-3 bg-slate-900/80 backdrop-blur-md rounded-lg border border-slate-700/50 text-xs text-slate-400 space-y-1">
          <p className="font-medium text-slate-300 mb-2">操作说明</p>
          <p><span className="text-cyan-400">左键拖拽:</span> 旋转视角</p>
          <p><span className="text-cyan-400">右键拖拽:</span> 平移</p>
          <p><span className="text-cyan-400">滚轮:</span> 缩放</p>
          <p><span className="text-cyan-400">Ctrl+拖拽:</span> 框选 (框选模式)</p>
          <p><span className="text-cyan-400">直接拖拽:</span> 套索 (套索模式)</p>
          <p><span className="text-amber-400">上色:</span> 选择颜色后点击上色按钮</p>
          <p><span className="text-red-400">Delete:</span> 删除选中点</p>
          <p><span className="text-emerald-400">导出PLY:</span> 下载彩色点云</p>
          <p><span className="text-slate-500">Esc:</span> 取消选择</p>
        </div>
      </div>
    </div>
  );
};
