import React, { useRef, useState } from 'react';
import {
  Volume2,
  VolumeX,
  Palette,
  Search,
  Globe,
  Hand,
  RotateCcw,
} from 'lucide-react';
import type { AnimatorSnapshot, ThemeKey, WidgetConfig } from '../types/widget';
import { THEME_LIST, WIDGET_THEMES } from '../utils/themes';
import { PikachuNoodleCanvas } from './PikachuNoodleCanvas';

interface LiveWidgetStageProps {
  config: WidgetConfig;
  snapshot: AnimatorSnapshot;
  browserInput: string;
  searchInput: string;
  onBrowserInputChange: (value: string) => void;
  onSearchInputChange: (value: string) => void;
  onVirtualTap: (label: string, source: string) => void;
  onToggleSound: () => void;
  onCycleTheme: () => void;
  onToggleTransparent: () => void;
  onResetCounter: () => void;
}

export const LiveWidgetStage: React.FC<LiveWidgetStageProps> = ({
  config,
  snapshot,
  browserInput,
  searchInput,
  onBrowserInputChange,
  onSearchInputChange,
  onVirtualTap,
  onToggleSound,
  onCycleTheme,
  onToggleTransparent,
  onResetCounter,
}) => {
  const theme = WIDGET_THEMES[config.theme];

  const stageRef = useRef<HTMLDivElement | null>(null);
  const [widgetOffset, setWidgetOffset] = useState<{ x: number; y: number }>({
    x: 0,
    y: 0,
  });
  const dragState = useRef<{
    dragging: boolean;
    moved: boolean;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  }>({
    dragging: false,
    moved: false,
    startX: 0,
    startY: 0,
    originX: 0,
    originY: 0,
  });

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target.closest('button')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragState.current = {
      dragging: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      originX: widgetOffset.x,
      originY: widgetOffset.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragState.current.dragging) return;
    const dx = e.clientX - dragState.current.startX;
    const dy = e.clientY - dragState.current.startY;
    if (dx * dx + dy * dy > 9) {
      dragState.current.moved = true;
    }
    const stageBounds = stageRef.current?.getBoundingClientRect();
    const maxX = stageBounds ? Math.max(90, stageBounds.width / 2 - 120) : 160;
    const maxY = stageBounds ? Math.max(40, stageBounds.height / 2 - 120) : 80;
    const clampedX = Math.max(-maxX, Math.min(maxX, dragState.current.originX + dx));
    const clampedY = Math.max(-maxY, Math.min(maxY, dragState.current.originY + dy));
    setWidgetOffset({ x: Math.round(clampedX), y: Math.round(clampedY) });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragState.current.dragging) {
      const wasClick = !dragState.current.moved;
      dragState.current.dragging = false;
      e.currentTarget.releasePointerCapture(e.pointerId);
      if (wasClick) {
        onVirtualTap('CLICK', 'Widget Click');
      }
    }
  };

  const isMidnight = theme.isDark;
  const isTransparent = config.transparentMode;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
      {/* Left: Floating Desktop Widget Canvas */}
      <div
        ref={stageRef}
        className="lg:col-span-6 relative rounded-2xl border border-[#E5E1D8] bg-[#ECE8DF] p-6 flex flex-col justify-between min-h-[440px] overflow-hidden select-none"
      >
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-xs text-[#57534E]">
            <span>Desktop Canvas</span>
            <span aria-hidden="true">·</span>
            <span>Drag anywhere to place</span>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onToggleTransparent}
              className="text-xs font-medium text-[#57534E] hover:text-[#1C1917] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isTransparent ? 'Show Card Frame' : 'Transparent Mode'}
            </button>
            <button
              type="button"
              onClick={() => setWidgetOffset({ x: 0, y: 0 })}
              className="text-xs font-medium text-[#57534E] hover:text-[#1C1917] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Center
            </button>
          </div>
        </div>

        {/* Simulated Draggable Borderless Godot Window */}
        <div className="flex-1 flex items-center justify-center py-6">
          <div
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            style={{
              backgroundColor: isTransparent ? 'transparent' : theme.surface,
              borderColor: isTransparent ? 'transparent' : theme.border,
              color: theme.text,
              transform: `translate3d(${widgetOffset.x}px, ${widgetOffset.y}px, 0)`,
            }}
            className={`w-[270px] rounded-[20px] p-4 cursor-grab active:cursor-grabbing transition-colors duration-150 ${
              isTransparent
                ? 'border-0 shadow-none'
                : 'border-2 shadow-[0_18px_40px_-18px_rgba(28,25,23,0.22)]'
            }`}
          >
            {/* Character Viewport */}
            <div className="relative h-[190px] flex items-center justify-center overflow-visible">
              {/* Speed Reactive Halo (card mode) */}
              {!isTransparent && (
                <div
                  aria-hidden="true"
                  style={{
                    backgroundColor: theme.accent,
                    opacity: Math.min(0.28, snapshot.energy * 0.28),
                    transform: `scale(${0.85 + snapshot.energy * 0.35})`,
                  }}
                  className="absolute w-36 h-36 rounded-full blur-xl pointer-events-none transition-opacity duration-75"
                />
              )}

              <PikachuNoodleCanvas
                eatEnergy={snapshot.eatEnergy}
                slurpPhase={snapshot.slurpPhase}
                chewPhase={snapshot.chewPhase}
                squash={snapshot.squash}
                bounceY={snapshot.bounceY}
                tiltDeg={snapshot.tiltDeg}
                isTransparent={isTransparent}
                themeSurface={theme.surface}
                themeBorder={theme.border}
                themeText={theme.text}
                themeMuted={theme.muted}
                themeBg={theme.bg}
              />
            </div>

            {/* Widget Footer HUD (hidden in pure Transparent Mode, matching Godot) */}
            {!isTransparent && (
              <div
                style={{ borderColor: theme.border }}
                className="pt-3 border-t flex items-center justify-between gap-3"
              >
                <div className="flex-1 min-w-0">
                  <div
                    style={{ backgroundColor: theme.border }}
                    className="w-full h-1.5 rounded-full overflow-hidden"
                  >
                    <div
                      style={{
                        width: `${Math.round(snapshot.normalizedSpeed * 100)}%`,
                        backgroundColor: theme.accent,
                      }}
                      className="h-full rounded-full transition-[width] duration-75"
                    />
                  </div>
                  <div
                    style={{ color: theme.muted }}
                    className="mt-1.5 text-[11px] font-mono tabular-nums truncate"
                  >
                    {snapshot.isIdle ? 'IDLE' : `${snapshot.cps.toFixed(0)} CPS`} ·{' '}
                    {snapshot.lastKey || 'READY'}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={onToggleSound}
                    aria-label={config.soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
                    style={{
                      backgroundColor: theme.bg,
                      borderColor: theme.border,
                      color: config.soundEnabled ? theme.accent : theme.muted,
                    }}
                    className="h-7 px-2 rounded-md border text-[11px] font-mono font-medium flex items-center gap-1 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2"
                  >
                    {config.soundEnabled ? (
                      <Volume2 className="w-3.5 h-3.5" />
                    ) : (
                      <VolumeX className="w-3.5 h-3.5" />
                    )}
                    <span>{config.soundEnabled ? 'SFX' : 'OFF'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={onCycleTheme}
                    aria-label="Cycle widget theme"
                    style={{
                      backgroundColor: theme.bg,
                      borderColor: theme.border,
                      color: theme.text,
                    }}
                    className="h-7 w-7 rounded-md border flex items-center justify-center cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2"
                    title={`Theme: ${theme.name}`}
                  >
                    <span
                      className="w-3 h-3 rounded-full"
                      style={{ backgroundColor: theme.accent }}
                    />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Bottom Placement & Render Loop Telemetry Strip */}
        <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-[#DCD6CA] text-xs text-[#57534E]">
          <div className="flex items-center gap-3 font-mono tabular-nums">
            <span>
              Pos: ({widgetOffset.x}, {widgetOffset.y})
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {snapshot.isIdle ? 'IDLE SLEEP (4 Hz)' : 'ACTIVE (60 Hz)'}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <Palette className="w-3.5 h-3.5 text-[#78716C]" />
            <span>
              {isTransparent ? 'Transparent Overlay' : `${theme.name} (${isMidnight ? 'Dark' : 'Light'})`}
            </span>
          </div>
        </div>
      </div>

      {/* Right: Cross-Context Keypress Simulator & Tactile Tap Pad */}
      <div className="lg:col-span-6 rounded-2xl border border-[#E5E1D8] bg-white p-6 flex flex-col justify-between gap-6">
        <div>
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-lg font-semibold text-[#1C1917]">
              Global Input Test Bench
            </h2>
            <button
              type="button"
              onClick={onResetCounter}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#57534E] hover:text-[#1C1917] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Counter</span>
            </button>
          </div>
          <p className="mt-1.5 text-sm text-[#57534E] leading-relaxed">
            Type anywhere on your keyboard or inside the simulated OS inputs below. Every keystroke triggers an immediate impulse, sound effect, and CPS recalculation.
          </p>

          <div className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="sim-browser-bar"
                className="flex items-center gap-2 text-xs font-medium text-[#44403C] mb-1.5"
              >
                <Globe className="w-3.5 h-3.5 text-[#78716C]" />
                <span>Simulated Browser Address Bar</span>
              </label>
              <input
                id="sim-browser-bar"
                type="text"
                value={browserInput}
                onChange={(e) => onBrowserInputChange(e.target.value)}
                placeholder="Type a URL or search query here..."
                className="w-full h-11 px-3.5 rounded-lg border border-[#DCD7CC] bg-[#FAF9F6] text-sm text-[#1C1917] placeholder:text-[#A8A29E] focus:outline-none focus:border-[#EA580C] focus:bg-white transition-colors"
              />
            </div>

            <div>
              <label
                htmlFor="sim-system-search"
                className="flex items-center gap-2 text-xs font-medium text-[#44403C] mb-1.5"
              >
                <Search className="w-3.5 h-3.5 text-[#78716C]" />
                <span>Simulated System Spotlight / Start Search</span>
              </label>
              <input
                id="sim-system-search"
                type="text"
                value={searchInput}
                onChange={(e) => onSearchInputChange(e.target.value)}
                placeholder="Type an app name or system command..."
                className="w-full h-11 px-3.5 rounded-lg border border-[#DCD7CC] bg-[#FAF9F6] text-sm text-[#1C1917] placeholder:text-[#A8A29E] focus:outline-none focus:border-[#EA580C] focus:bg-white transition-colors"
              />
            </div>
          </div>
        </div>

        {/* Tactile Tap Pad + Live Metrics */}
        <div className="space-y-4 pt-4 border-t border-[#E5E1D8]">
          <button
            type="button"
            onClick={() => onVirtualTap('TAP_PAD', 'Virtual Pad')}
            className="w-full py-3.5 px-4 rounded-xl bg-[#1C1917] hover:bg-[#292524] active:scale-[0.99] text-white text-sm font-medium flex items-center justify-center gap-2.5 transition-transform duration-100 cursor-pointer whitespace-nowrap"
          >
            <Hand className="w-4 h-4 text-[#F59E0B]" />
            <span>Tap Here to Test Reaction & Sound</span>
          </button>

          <div className="grid grid-cols-4 gap-3 text-left">
            <div className="py-2">
              <div className="text-xs text-[#78716C]">Speed</div>
              <div className="mt-0.5 text-lg font-semibold font-mono tabular-nums text-[#1C1917]">
                {snapshot.cps.toFixed(1)} <span className="text-xs font-normal text-[#78716C]">CPS</span>
              </div>
            </div>
            <div className="py-2">
              <div className="text-xs text-[#78716C]">Est. Pace</div>
              <div className="mt-0.5 text-lg font-semibold font-mono tabular-nums text-[#1C1917]">
                {Math.round(snapshot.wpmEst)} <span className="text-xs font-normal text-[#78716C]">WPM</span>
              </div>
            </div>
            <div className="py-2">
              <div className="text-xs text-[#78716C]">Latency</div>
              <div className="mt-0.5 text-lg font-semibold font-mono tabular-nums text-[#1C1917]">
                {snapshot.lastLatencyMs.toFixed(2)} <span className="text-xs font-normal text-[#78716C]">ms</span>
              </div>
            </div>
            <div className="py-2">
              <div className="text-xs text-[#78716C]">Keystrokes</div>
              <div className="mt-0.5 text-lg font-semibold font-mono tabular-nums text-[#1C1917]">
                {snapshot.totalTaps}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export function getNextThemeKey(current: ThemeKey): ThemeKey {
  const idx = THEME_LIST.findIndex((t) => t.key === current);
  return THEME_LIST[(idx + 1) % THEME_LIST.length].key;
}
