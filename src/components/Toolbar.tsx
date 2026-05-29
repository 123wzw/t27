import React, { useState } from 'react';
import { MousePointer2, Lasso, RotateCcw, Trash2, Paintbrush, Download } from 'lucide-react';
import type { SelectionMode } from '../../shared/types';
import { usePointCloudStore } from '../store/usePointCloudStore';

interface ToolbarProps {
  onResetCamera: () => void;
  onDeleteSelected: () => void;
  onColorSelected: () => void;
  onExport: () => void;
  hasSelection: boolean;
  isExporting: boolean;
}

export const Toolbar: React.FC<ToolbarProps> = ({
  onResetCamera,
  onDeleteSelected,
  onColorSelected,
  onExport,
  hasSelection,
  isExporting,
}) => {
  const { selectionMode, setSelectionMode, selectedColor, setSelectedColor } = usePointCloudStore();
  const [colorInput, setColorInput] = useState(selectedColor);

  const handleColorChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setColorInput(value);
    if (/^#[0-9A-Fa-f]{6}$/.test(value)) {
      setSelectedColor(value);
    }
  };

  const handleColorPickerChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setColorInput(value);
    setSelectedColor(value);
  };

  return (
    <div className="absolute top-4 left-1/2 -translate-x-1/2 z-20">
      <div className="flex flex-wrap items-center justify-center gap-2 px-4 py-2 bg-slate-900/80 backdrop-blur-md rounded-xl border border-slate-700/50 shadow-2xl">
        <div className="flex items-center gap-1 pr-3 border-r border-slate-700">
          <span className="text-xs text-slate-400 mr-2">选择模式</span>
          <button
            onClick={() => setSelectionMode('box')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-all ${
              selectionMode === 'box'
                ? 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/50'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
            }`}
            title="框选 (Ctrl+拖拽)"
          >
            <MousePointer2 size={16} />
            <span>框选</span>
          </button>
          <button
            onClick={() => setSelectionMode('lasso')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-all ${
              selectionMode === 'lasso'
                ? 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/50'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
            }`}
            title="套索选择"
          >
            <Lasso size={16} />
            <span>套索</span>
          </button>
        </div>

        <div className="flex items-center gap-2 pr-3 border-r border-slate-700">
          <span className="text-xs text-slate-400">颜色</span>
          <div className="flex items-center gap-1">
            <input
              type="color"
              value={selectedColor}
              onChange={handleColorPickerChange}
              className="w-8 h-8 rounded cursor-pointer border-0 bg-transparent"
              title="选择颜色"
            />
            <input
              type="text"
              value={colorInput}
              onChange={handleColorChange}
              placeholder="#FF0000"
              className="w-24 px-2 py-1 text-sm bg-slate-800 border border-slate-600 rounded text-slate-200 font-mono focus:outline-none focus:border-cyan-500"
              maxLength={7}
            />
          </div>
          <button
            onClick={onColorSelected}
            disabled={!hasSelection}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-all ${
              hasSelection
                ? 'text-amber-400 hover:text-amber-300 hover:bg-amber-500/20 border border-amber-500/30'
                : 'text-slate-600 cursor-not-allowed'
            }`}
            title="给选中点上色"
          >
            <Paintbrush size={16} />
            <span>上色</span>
          </button>
        </div>

        <div className="flex items-center gap-1">
          <button
            onClick={onResetCamera}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-all"
            title="重置视角"
          >
            <RotateCcw size={16} />
            <span>重置视角</span>
          </button>
          <button
            onClick={onDeleteSelected}
            disabled={!hasSelection}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-all ${
              hasSelection
                ? 'text-red-400 hover:text-red-300 hover:bg-red-500/20 border border-red-500/30'
                : 'text-slate-600 cursor-not-allowed'
            }`}
            title="删除选中点 (Delete)"
          >
            <Trash2 size={16} />
            <span>删除</span>
          </button>
          <button
            onClick={onExport}
            disabled={isExporting}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-all ${
              isExporting
                ? 'text-slate-600 cursor-not-allowed'
                : 'text-emerald-400 hover:text-emerald-300 hover:bg-emerald-500/20 border border-emerald-500/30'
            }`}
            title="导出彩色PLY文件"
          >
            <Download size={16} />
            <span>{isExporting ? '导出中...' : '导出PLY'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
