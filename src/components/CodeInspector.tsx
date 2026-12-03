import React, { useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import {
  PYTHON_WIDGET_FILES,
  generateConfigJson,
} from '../data/pythonSource';
import {
  GODOT_WIDGET_FILES,
  generateGodotSettingsCfg,
} from '../data/godotSource';
import type { EngineRuntime, WidgetConfig } from '../types/widget';

type GodotFileTab =
  | 'widget_controller.gd'
  | 'settings_window.gd'
  | 'startup_manager.gd'
  | 'win_key_hook.ps1'
  | 'mac_key_hook.swift'
  | 'white_key.gdshader'
  | 'Win32GlobalHook.cs'
  | 'global_key_bridge.py'
  | 'project.godot'
  | 'Main.tscn'
  | 'widget_settings.cfg'
  | 'README.md';

type PygameFileTab = 'widget.py' | 'config.json' | 'requirements.txt' | 'README.md';

interface CodeInspectorProps {
  config: WidgetConfig;
  onRuntimeChange: (runtime: EngineRuntime) => void;
  onDownloadBundle: () => void;
  isDownloading: boolean;
}

const GODOT_TABS: GodotFileTab[] = [
  'widget_controller.gd',
  'settings_window.gd',
  'startup_manager.gd',
  'win_key_hook.ps1',
  'mac_key_hook.swift',
  'white_key.gdshader',
  'Win32GlobalHook.cs',
  'global_key_bridge.py',
  'project.godot',
  'Main.tscn',
  'widget_settings.cfg',
  'README.md',
];

const PYGAME_TABS: PygameFileTab[] = [
  'widget.py',
  'config.json',
  'requirements.txt',
  'README.md',
];

export const CodeInspector: React.FC<CodeInspectorProps> = ({
  config,
  onRuntimeChange,
  onDownloadBundle,
  isDownloading,
}) => {
  const [godotTab, setGodotTab] = useState<GodotFileTab>('widget_controller.gd');
  const [pygameTab, setPygameTab] = useState<PygameFileTab>('widget.py');
  const [copied, setCopied] = useState(false);

  const isGodot = config.runtime === 'godot4';
  const activeFileName = isGodot ? godotTab : pygameTab;

  const fileContent = isGodot
    ? godotTab === 'widget_settings.cfg'
      ? generateGodotSettingsCfg(config)
      : GODOT_WIDGET_FILES[godotTab]
    : pygameTab === 'config.json'
      ? generateConfigJson(config)
      : PYTHON_WIDGET_FILES[pygameTab];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(fileContent);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard fallback ignored cleanly
    }
  };

  const handleDownloadSingle = () => {
    const blob = new Blob([fileContent], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = activeFileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="rounded-2xl border border-[#E5E1D8] bg-white overflow-hidden">
      <div className="px-6 py-4 border-b border-[#E5E1D8] flex flex-wrap items-center justify-between gap-4">
        {/* Runtime Engine Switcher */}
        <div className="flex items-center gap-1 p-1 bg-[#F3F0EA] rounded-lg">
          <button
            type="button"
            onClick={() => onRuntimeChange('godot4')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              isGodot
                ? 'bg-white text-[#1C1917] shadow-xs'
                : 'text-[#57534E] hover:text-[#1C1917]'
            }`}
          >
            Godot 4 (GDScript)
          </button>
          <button
            type="button"
            onClick={() => onRuntimeChange('pygame')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              !isGodot
                ? 'bg-white text-[#1C1917] shadow-xs'
                : 'text-[#57534E] hover:text-[#1C1917]'
            }`}
          >
            Python + Pygame
          </button>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleCopy}
            className="px-3 py-2 text-xs font-medium text-[#44403C] bg-[#FAF9F6] hover:bg-[#F3F0EA] border border-[#E5E1D8] rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-[#15803D]" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            <span>{copied ? 'Copied' : 'Copy File'}</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadSingle}
            className="px-3 py-2 text-xs font-medium text-[#44403C] bg-[#FAF9F6] hover:bg-[#F3F0EA] border border-[#E5E1D8] rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Save {activeFileName}</span>
          </button>

          <button
            type="button"
            onClick={onDownloadBundle}
            disabled={isDownloading}
            className="px-4 py-2 text-xs font-medium text-white bg-[#EA580C] hover:bg-[#C2410C] disabled:opacity-60 rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>
              {isDownloading
                ? 'Bundling...'
                : isGodot
                  ? 'Download Godot 4 Project (.zip)'
                  : 'Download Pygame Project (.zip)'}
            </span>
          </button>
        </div>
      </div>

      {/* File Tabs Row */}
      <div className="px-6 py-2.5 border-b border-[#E5E1D8] bg-[#FAF9F6] flex items-center gap-1.5 overflow-x-auto">
        {isGodot
          ? GODOT_TABS.map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setGodotTab(tab)}
                className={`px-2.5 py-1 text-xs font-mono rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  godotTab === tab
                    ? 'bg-[#1C1917] text-white'
                    : 'text-[#57534E] hover:text-[#1C1917] hover:bg-[#EFECE4]'
                }`}
              >
                {tab}
              </button>
            ))
          : PYGAME_TABS.map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setPygameTab(tab)}
                className={`px-2.5 py-1 text-xs font-mono rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  pygameTab === tab
                    ? 'bg-[#1C1917] text-white'
                    : 'text-[#57534E] hover:text-[#1C1917] hover:bg-[#EFECE4]'
                }`}
              >
                {tab}
              </button>
            ))}
      </div>

      <div className="bg-[#18181B] text-[#E4E4E7] p-6 overflow-x-auto max-h-[500px] overflow-y-auto">
        <pre className="text-[12.5px] leading-relaxed font-mono">
          <code>{fileContent}</code>
        </pre>
      </div>
    </div>
  );
};
