import React from 'react';
import { Database, MousePointerClick, Wifi, WifiOff, Trash2 } from 'lucide-react';
import { usePointCloudStore } from '../store/usePointCloudStore';

export const StatusBar: React.FC = () => {
  const {
    totalPoints,
    visiblePoints,
    selectedIndices,
    deletedHashes,
    wsConnected,
    selectionMode,
    isLoading,
  } = usePointCloudStore();

  const deletedCount = deletedHashes.size;
  const selectedCount = selectedIndices.size;

  return (
    <div className="absolute bottom-0 left-0 right-0 z-20">
      <div className="flex items-center justify-between px-6 py-3 bg-slate-900/80 backdrop-blur-md border-t border-slate-700/50">
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-2">
            <Database size={14} className="text-cyan-400" />
            <span className="text-sm text-slate-400">
              总点数: <span className="text-slate-200 font-mono">{totalPoints.toLocaleString()}</span>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Database size={14} className="text-emerald-400" />
            <span className="text-sm text-slate-400">
              可见: <span className="text-emerald-400 font-mono">{visiblePoints.toLocaleString()}</span>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Trash2 size={14} className="text-red-400" />
            <span className="text-sm text-slate-400">
              已删除: <span className="text-red-400 font-mono">{deletedCount.toLocaleString()}</span>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <MousePointerClick size={14} className="text-orange-400" />
            <span className="text-sm text-slate-400">
              选中: <span className="text-orange-400 font-mono">{selectedCount.toLocaleString()}</span>
            </span>
          </div>
        </div>

        <div className="flex items-center gap-6">
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500">模式:</span>
            <span className="text-xs px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-400 border border-cyan-500/30">
              {selectionMode === 'box' ? '框选' : '套索'}
            </span>
          </div>
          <div className="flex items-center gap-2">
            {wsConnected ? (
              <>
                <Wifi size={14} className="text-emerald-400" />
                <span className="text-sm text-emerald-400">已连接</span>
              </>
            ) : (
              <>
                <WifiOff size={14} className="text-red-400" />
                <span className="text-sm text-red-400">未连接</span>
              </>
            )}
          </div>
          {isLoading && (
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full bg-cyan-400 animate-pulse" />
              <span className="text-sm text-cyan-400">加载中...</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
