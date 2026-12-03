import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Download, Volume2, VolumeX } from 'lucide-react';
import { LiveWidgetStage, getNextThemeKey } from './components/LiveWidgetStage';
import { CodeInspector } from './components/CodeInspector';
import { downloadWidgetBundle } from './data/pythonSource';
import { downloadGodotBundle } from './data/godotSource';
import { soundEngine } from './utils/soundEngine';
import { THEME_LIST } from './utils/themes';
import type {
  AnimatorSnapshot,
  EngineRuntime,
  KeyEventEntry,
  SoundProfile,
  ThemeKey,
  WidgetConfig,
} from './types/widget';

const LEFT_HAND_CHARS = new Set('qwertasdfgzxcvb12345`~!@#$%'.split(''));

const INITIAL_CONFIG: WidgetConfig = {
  runtime: 'godot4',
  theme: 'ramen_cream',
  sensitivity: 1.0,
  soundEnabled: false,
  soundProfile: 'mechanical',
  alwaysOnTop: true,
  transparentMode: true,
  launchAtStartup: true,
  reactOnKeyRepeat: false,
  adaptiveIdleFps: true,
};

const INITIAL_SNAPSHOT: AnimatorSnapshot = {
  cps: 0,
  wpmEst: 0,
  normalizedSpeed: 0,
  energy: 0,
  eatEnergy: 0,
  slurpPhase: 0,
  chewPhase: 0,
  squash: 0,
  bounceY: 0,
  tiltDeg: 0,
  totalTaps: 0,
  lastKey: '',
  lastLatencyMs: 0,
  isIdle: true,
  currentFps: 4,
};

const SOUND_PROFILES: { key: SoundProfile; label: string }[] = [
  { key: 'mechanical', label: 'Mechanical Click' },
  { key: 'soft_pop', label: 'Soft Pop' },
  { key: 'retro_chime', label: 'Retro Chime' },
];

export default function App() {
  const [config, setConfig] = useState<WidgetConfig>(INITIAL_CONFIG);
  const [snapshot, setSnapshot] = useState<AnimatorSnapshot>(INITIAL_SNAPSHOT);
  const [eventLog, setEventLog] = useState<KeyEventEntry[]>([]);
  const [browserInput, setBrowserInput] = useState<string>('');
  const [searchInput, setSearchInput] = useState<string>('');
  const [isDownloading, setIsDownloading] = useState<boolean>(false);

  const physicsRef = useRef({
    tapTimestamps: [] as number[],
    energy: 0,
    eatEnergy: 0,
    slurpPhase: 0,
    chewPhase: 0,
    squash: 0,
    bounceY: 0,
    tiltDeg: 0,
    totalTaps: 0,
    lastKey: '',
    lastLatencyMs: 0,
    activeUntil: 0,
    lastSideToggle: 1,
    nextEventId: 1,
  });

  const configRef = useRef(config);
  configRef.current = config;

  const prefersReducedMotionRef = useRef(false);
  useEffect(() => {
    if (typeof window !== 'undefined' && window.matchMedia) {
      const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
      prefersReducedMotionRef.current = mq.matches;
      const listener = (ev: MediaQueryListEvent) => {
        prefersReducedMotionRef.current = ev.matches;
      };
      mq.addEventListener('change', listener);
      return () => mq.removeEventListener('change', listener);
    }
  }, []);

  const triggerTap = useCallback(
    (keyLabel: string, sourceContext: string, eventTimestampMs?: number) => {
      const nowPerf = performance.now();
      const rawLatency =
        eventTimestampMs !== undefined
          ? Math.max(0.05, nowPerf - eventTimestampMs)
          : 0.08;

      const cfg = configRef.current;
      const p = physicsRef.current;
      const gain = Math.max(0.2, Math.min(2.5, cfg.sensitivity));
      const motionScale = prefersReducedMotionRef.current ? 0.25 : 1;

      const normalizedChar = keyLabel.toLowerCase();
      let side: 'L' | 'R' = 'R';
      if (normalizedChar.length === 1) {
        side = LEFT_HAND_CHARS.has(normalizedChar) ? 'L' : 'R';
      } else {
        p.lastSideToggle *= -1;
        side = p.lastSideToggle < 0 ? 'L' : 'R';
      }

      p.tapTimestamps.push(nowPerf);
      const cutoff = nowPerf - 1000;
      while (p.tapTimestamps.length > 0 && p.tapTimestamps[0] < cutoff) {
        p.tapTimestamps.shift();
      }

      const cps = p.tapTimestamps.length;
      p.totalTaps += 1;
      p.lastKey = keyLabel;
      p.lastLatencyMs = rawLatency;
      p.activeUntil = nowPerf + 1600;

      p.energy = Math.min(1.0, p.energy + 0.35 * gain);
      p.eatEnergy = Math.min(1.0, p.eatEnergy + 0.55 * gain);
      p.slurpPhase += 0.38 * gain * motionScale;
      p.squash = Math.min(0.24, 0.11 * gain * motionScale);
      p.bounceY = Math.min(18, 9 * gain * motionScale);
      p.tiltDeg = (side === 'L' ? -1 : 1) * Math.min(9.5, 4.5 * gain * motionScale);

      if (sourceContext !== 'Widget Click') {
        soundEngine.playTap(cfg.soundProfile, cfg.soundEnabled);
      }

      const formattedTime = new Date().toLocaleTimeString([], {
        hour12: false,
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });

      const entry: KeyEventEntry = {
        id: p.nextEventId++,
        keyLabel,
        sourceContext,
        handSide: side,
        latencyMs: rawLatency,
        cpsAtTap: cps,
        timestamp: formattedTime,
      };

      setEventLog((prev) => [entry, ...prev].slice(0, 8));
    },
    [],
  );

  // Global window keyboard listener (mirrors Godot UDP global hook / pynput)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.repeat && !configRef.current.reactOnKeyRepeat) return;

      const activeEl = document.activeElement as HTMLElement | null;
      let context = 'Global Window';
      if (activeEl?.id === 'sim-browser-bar') {
        context = 'Browser Bar';
      } else if (activeEl?.id === 'sim-system-search') {
        context = 'System Search';
      }

      const label =
        e.key === ' '
          ? 'SPACE'
          : e.key.length === 1
            ? e.key.toUpperCase()
            : e.key.toUpperCase();

      triggerTap(label, context, e.timeStamp);
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [triggerTap]);

  // Adaptive Low-CPU Render Loop (60 Hz active, 4 Hz idle sleep)
  useEffect(() => {
    let rafId = 0;
    let lastFrameTime = performance.now();
    let lastIdlePush = 0;

    const tick = (now: number) => {
      const p = physicsRef.current;
      const cfg = configRef.current;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameTime) / 1000));
      lastFrameTime = now;

      const cutoff = now - 1000;
      while (p.tapTimestamps.length > 0 && p.tapTimestamps[0] < cutoff) {
        p.tapTimestamps.shift();
      }

      const isWithinActiveWindow = now < p.activeUntil;
      const shouldSleep = cfg.adaptiveIdleFps && !isWithinActiveWindow;

      if (!shouldSleep || now - lastIdlePush >= 250) {
        if (shouldSleep) {
          lastIdlePush = now;
        }

        const decay = Math.exp(-13.0 * dt);
        const slowDecay = Math.exp(-5.0 * dt);
        const eatDecay = Math.exp(-3.8 * dt);
        p.squash *= decay;
        p.bounceY *= decay;
        p.tiltDeg *= decay;
        p.energy *= slowDecay;
        p.eatEnergy *= eatDecay;

        if (p.eatEnergy > 0.01) {
          const motionScale = prefersReducedMotionRef.current ? 0.25 : 1;
          p.slurpPhase += dt * (4.2 + p.eatEnergy * 8.5) * motionScale;
          p.chewPhase += dt * (12.0 + p.eatEnergy * 10.0) * motionScale;
        }

        if (Math.abs(p.squash) < 0.001) p.squash = 0;
        if (Math.abs(p.bounceY) < 0.05) p.bounceY = 0;
        if (Math.abs(p.tiltDeg) < 0.05) p.tiltDeg = 0;
        if (p.energy < 0.005) p.energy = 0;
        if (p.eatEnergy < 0.005) p.eatEnergy = 0;

        const cps = p.tapTimestamps.length;
        const normalizedSpeed = Math.min(1.0, (cps * cfg.sensitivity) / 10.0);

        setSnapshot({
          cps,
          wpmEst: cps * 12,
          normalizedSpeed,
          energy: p.energy,
          eatEnergy: p.eatEnergy,
          slurpPhase: p.slurpPhase,
          chewPhase: p.chewPhase,
          squash: p.squash,
          bounceY: p.bounceY,
          tiltDeg: p.tiltDeg,
          totalTaps: p.totalTaps,
          lastKey: p.lastKey,
          lastLatencyMs: p.lastLatencyMs,
          isIdle: shouldSleep,
          currentFps: shouldSleep ? 4 : 60,
        });
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  const handleDownloadBundle = async () => {
    setIsDownloading(true);
    try {
      if (config.runtime === 'godot4') {
        await downloadGodotBundle(config);
      } else {
        await downloadWidgetBundle(config);
      }
    } finally {
      setIsDownloading(false);
    }
  };

  const handleResetCounter = () => {
    physicsRef.current.totalTaps = 0;
    physicsRef.current.lastKey = '';
    physicsRef.current.lastLatencyMs = 0;
    physicsRef.current.tapTimestamps = [];
    setEventLog([]);
    setSnapshot((prev) => ({
      ...prev,
      cps: 0,
      wpmEst: 0,
      normalizedSpeed: 0,
      totalTaps: 0,
      lastKey: '',
      lastLatencyMs: 0,
    }));
  };

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#1C1917]">
      {/* Top Bar Contract: strictly 3 zones */}
      <header className="border-b border-[#E5E1D8] bg-[#FAF9F6]/95 backdrop-blur-sm sticky top-0 z-30">
        <div className="max-w-[1200px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#stage"
            className="text-lg font-bold tracking-tight text-[#1C1917] whitespace-nowrap shrink-0"
          >
            PikaPulse
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#57534E]">
            <a
              href="#stage"
              className="hover:text-[#1C1917] transition-colors whitespace-nowrap shrink-0"
            >
              Live Stage
            </a>
            <a
              href="#settings"
              className="hover:text-[#1C1917] transition-colors whitespace-nowrap shrink-0"
            >
              Settings
            </a>
            <a
              href="#events"
              className="hover:text-[#1C1917] transition-colors whitespace-nowrap shrink-0"
            >
              Event Log
            </a>
            <a
              href="#engine-core"
              className="hover:text-[#1C1917] transition-colors whitespace-nowrap shrink-0"
            >
              Engine Core
            </a>
          </nav>

          <button
            type="button"
            onClick={handleDownloadBundle}
            disabled={isDownloading}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#1C1917] hover:bg-[#292524] disabled:opacity-60 rounded-lg inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>
              {isDownloading
                ? 'Bundling...'
                : config.runtime === 'godot4'
                  ? 'Download Godot 4'
                  : 'Download Pygame'}
            </span>
          </button>
        </div>
      </header>

      <main className="max-w-[1200px] mx-auto px-6 py-10 space-y-14">
        {/* Hero & Interactive Live Stage */}
        <section id="stage" className="space-y-6">
          <div className="max-w-3xl space-y-3">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#6B655E]">
              <span>Godot 4.3+ (GDScript)</span>
              <span aria-hidden="true">·</span>
              <span>Transparent &amp; Always-on-Top</span>
              <span aria-hidden="true">·</span>
              <span>Auto-Start on Boot</span>
              <span aria-hidden="true">·</span>
              <span>Python + Pygame Core</span>
            </div>
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#1C1917] text-balance">
              Always-on-top Godot desktop widget that launches at startup and reacts everywhere.
            </h1>
            <p className="text-base text-[#57534E] leading-relaxed">
              Place Pikachu anywhere on your screen in card or pure transparent mode, register auto-start at OS boot across Windows, macOS, and Linux, and capture every global keypress with minimal background CPU usage.
            </p>
          </div>

          <LiveWidgetStage
            config={config}
            snapshot={snapshot}
            browserInput={browserInput}
            searchInput={searchInput}
            onBrowserInputChange={setBrowserInput}
            onSearchInputChange={setSearchInput}
            onVirtualTap={(label, source) => triggerTap(label, source)}
            onToggleSound={() =>
              setConfig((prev) => ({
                ...prev,
                soundEnabled: !prev.soundEnabled,
              }))
            }
            onCycleTheme={() =>
              setConfig((prev) => ({
                ...prev,
                theme: getNextThemeKey(prev.theme),
              }))
            }
            onToggleTransparent={() =>
              setConfig((prev) => ({
                ...prev,
                transparentMode: !prev.transparentMode,
              }))
            }
            onResetCounter={handleResetCounter}
          />
        </section>

        {/* Controls & Live Event Listener Buffer */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Left: Adjustable Sensitivity, Theme & Sound Controls */}
          <div
            id="settings"
            className="lg:col-span-6 rounded-2xl border border-[#E5E1D8] bg-white p-6 space-y-6"
          >
            <div>
              <h2 className="text-lg font-semibold text-[#1C1917]">
                Widget Behavior &amp; Startup Controls
              </h2>
              <p className="mt-1 text-sm text-[#57534E]">
                Adjust live physics, transparency, startup registration, and theme settings synced to your exported project.
              </p>
            </div>

            {/* Sensitivity Slider */}
            <div className="space-y-2 pt-2 border-t border-[#E5E1D8]">
              <div className="flex items-center justify-between text-sm">
                <label htmlFor="sensitivity-slider" className="font-medium text-[#1C1917]">
                  Typing Sensitivity
                </label>
                <span className="font-mono tabular-nums text-xs font-semibold text-[#EA580C]">
                  {config.sensitivity.toFixed(1)}x
                </span>
              </div>
              <input
                id="sensitivity-slider"
                type="range"
                min={0.2}
                max={2.5}
                step={0.1}
                value={config.sensitivity}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    sensitivity: parseFloat(e.target.value),
                  }))
                }
                className="w-full accent-[#EA580C] cursor-pointer"
              />
              <div className="flex justify-between text-xs text-[#78716C]">
                <span>0.2x Subtle</span>
                <span>1.0x Balanced</span>
                <span>2.5x High Energy</span>
              </div>
            </div>

            {/* Theme Customization */}
            <div className="space-y-2.5 pt-2 border-t border-[#E5E1D8]">
              <div className="text-sm font-medium text-[#1C1917]">
                Widget Theme Preset
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {THEME_LIST.map((t) => {
                  const active = config.theme === t.key;
                  return (
                    <button
                      key={t.key}
                      type="button"
                      onClick={() =>
                        setConfig((prev) => ({ ...prev, theme: t.key as ThemeKey }))
                      }
                      className={`px-3 py-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-[#1C1917] bg-[#FAF9F6]'
                          : 'border-[#E5E1D8] bg-white hover:bg-[#FAF9F6]'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className="w-3.5 h-3.5 rounded-full border border-black/10 shrink-0"
                          style={{ backgroundColor: t.surface }}
                        />
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: t.accent }}
                        />
                      </div>
                      <div className="mt-1.5 text-xs font-medium text-[#1C1917] truncate">
                        {t.name}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Sound Effect Toggle & Profile */}
            <div className="space-y-3 pt-2 border-t border-[#E5E1D8]">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-medium text-[#1C1917]">
                    Keypress Sound Effects
                  </div>
                  <div className="text-xs text-[#78716C]">
                    Procedural AudioStreamGenerator buffers with zero external audio files
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setConfig((prev) => ({
                      ...prev,
                      soundEnabled: !prev.soundEnabled,
                    }))
                  }
                  className={`px-3.5 py-2 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    config.soundEnabled
                      ? 'bg-[#1C1917] text-white border-[#1C1917]'
                      : 'bg-[#FAF9F6] text-[#57534E] border-[#E5E1D8]'
                  }`}
                >
                  {config.soundEnabled ? (
                    <Volume2 className="w-3.5 h-3.5" />
                  ) : (
                    <VolumeX className="w-3.5 h-3.5" />
                  )}
                  <span>{config.soundEnabled ? 'Sound On' : 'Muted'}</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 p-1 bg-[#F3F0EA] rounded-lg">
                {SOUND_PROFILES.map((sp) => (
                  <button
                    key={sp.key}
                    type="button"
                    onClick={() => {
                      setConfig((prev) => ({ ...prev, soundProfile: sp.key }));
                      soundEngine.playTap(sp.key, true);
                    }}
                    className={`flex-1 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      config.soundProfile === sp.key
                        ? 'bg-white text-[#1C1917] shadow-xs'
                        : 'text-[#57534E] hover:text-[#1C1917]'
                    }`}
                  >
                    {sp.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Runtime & OS Startup Flags */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#E5E1D8]">
              <label className="flex items-center justify-between gap-2 p-3 rounded-xl border border-[#E5E1D8] bg-[#FAF9F6] cursor-pointer">
                <span className="text-xs font-medium text-[#1C1917]">
                  Launch at System Startup
                </span>
                <input
                  type="checkbox"
                  checked={config.launchAtStartup}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      launchAtStartup: e.target.checked,
                    }))
                  }
                  className="accent-[#EA580C] w-4 h-4 cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between gap-2 p-3 rounded-xl border border-[#E5E1D8] bg-[#FAF9F6] cursor-pointer">
                <span className="text-xs font-medium text-[#1C1917]">
                  Transparent Overlay Mode
                </span>
                <input
                  type="checkbox"
                  checked={config.transparentMode}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      transparentMode: e.target.checked,
                    }))
                  }
                  className="accent-[#EA580C] w-4 h-4 cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between gap-2 p-3 rounded-xl border border-[#E5E1D8] bg-[#FAF9F6] cursor-pointer">
                <span className="text-xs font-medium text-[#1C1917]">
                  Adaptive Idle CPU
                </span>
                <input
                  type="checkbox"
                  checked={config.adaptiveIdleFps}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      adaptiveIdleFps: e.target.checked,
                    }))
                  }
                  className="accent-[#EA580C] w-4 h-4 cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between gap-2 p-3 rounded-xl border border-[#E5E1D8] bg-[#FAF9F6] cursor-pointer">
                <span className="text-xs font-medium text-[#1C1917]">
                  Always on Top
                </span>
                <input
                  type="checkbox"
                  checked={config.alwaysOnTop}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      alwaysOnTop: e.target.checked,
                    }))
                  }
                  className="accent-[#EA580C] w-4 h-4 cursor-pointer"
                />
              </label>
            </div>
          </div>

          {/* Right: Real-Time Event Listener Queue Log */}
          <div
            id="events"
            className="lg:col-span-6 rounded-2xl border border-[#E5E1D8] bg-white p-6 flex flex-col"
          >
            <div className="flex items-center justify-between gap-4 pb-4 border-b border-[#E5E1D8]">
              <div>
                <h2 className="text-lg font-semibold text-[#1C1917]">
                  Event Listener Queue
                </h2>
                <p className="mt-1 text-sm text-[#57534E]">
                  Recent captured inputs dispatched to the character state machine.
                </p>
              </div>
              <div className="text-right font-mono tabular-nums text-xs text-[#57534E] shrink-0">
                <div>{snapshot.currentFps} FPS</div>
                <div>{snapshot.isIdle ? 'Sleep Wait' : 'Active'}</div>
              </div>
            </div>

            {eventLog.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-12 px-4">
                <div className="text-sm font-medium text-[#1C1917]">
                  Waiting for keyboard input
                </div>
                <p className="mt-1 text-xs text-[#78716C] max-w-xs">
                  Press any key on your keyboard, type in the simulated browser or search bars above, or click the tap pad.
                </p>
              </div>
            ) : (
              <div className="flex-1 overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#E5E1D8] text-xs font-medium text-[#78716C]">
                      <th className="py-2.5 pr-3">Key</th>
                      <th className="py-2.5 px-3">Input Source</th>
                      <th className="py-2.5 px-3">Tilt</th>
                      <th className="py-2.5 px-3 text-right">CPS</th>
                      <th className="py-2.5 pl-3 text-right">Latency</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F0EDE6] text-xs font-mono tabular-nums">
                    {eventLog.map((ev) => (
                      <tr key={ev.id} className="hover:bg-[#FAF9F6]">
                        <td className="py-2.5 pr-3 font-semibold text-[#1C1917]">
                          {ev.keyLabel}
                        </td>
                        <td className="py-2.5 px-3 font-sans text-[#57534E]">
                          {ev.sourceContext}
                        </td>
                        <td className="py-2.5 px-3 text-[#57534E]">
                          {ev.handSide === 'L' ? 'Left' : 'Right'}
                        </td>
                        <td className="py-2.5 px-3 text-right text-[#1C1917]">
                          {ev.cpsAtTap}
                        </td>
                        <td className="py-2.5 pl-3 text-right text-[#EA580C]">
                          {ev.latencyMs.toFixed(2)} ms
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>

        {/* Architecture Pillars + Engine Source Inspector */}
        <section id="engine-core" className="space-y-6">
          <div className="space-y-2">
            <h2 className="text-2xl font-bold tracking-tight text-[#1C1917]">
              Godot 4 &amp; Desktop Core Architecture
            </h2>
            <p className="text-sm text-[#57534E] max-w-2xl leading-relaxed">
              Built for always-on-top transparent desktop placement, OS boot persistence, and global screen-wide typing detection with low background CPU.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 py-4 border-y border-[#E5E1D8]">
            <div>
              <h3 className="text-sm font-semibold text-[#1C1917]">
                01. Free Placement &amp; Transparency
              </h3>
              <p className="mt-1.5 text-sm text-[#57534E] leading-relaxed">
                Borderless always-on-top window with per-pixel transparency, a GPU white-key shader for Pikachu, and saved coordinates so it reopens right where you left it.
              </p>
            </div>
            <div>
              <h3 className="text-sm font-semibold text-[#1C1917]">
                02. Auto-Start at System Boot
              </h3>
              <p className="mt-1.5 text-sm text-[#57534E] leading-relaxed">
                StartupManager registers PikaPulse directly in Windows HKCU Run, macOS LaunchAgents, or Linux XDG autostart via the right-click context menu.
              </p>
            </div>
            <div>
              <h3 className="text-sm font-semibold text-[#1C1917]">
                03. Zero-Install Screen-Wide Hook
              </h3>
              <p className="mt-1.5 text-sm text-[#57534E] leading-relaxed">
                Uses Windows built-in WH_KEYBOARD_LL (no Python or pip needed), macOS CGEventTap, or optional Godot .NET C# to capture global keystrokes while sleeping in low-processor mode when idle.
              </p>
            </div>
          </div>

          <CodeInspector
            config={config}
            onRuntimeChange={(runtime: EngineRuntime) =>
              setConfig((prev) => ({ ...prev, runtime }))
            }
            onDownloadBundle={handleDownloadBundle}
            isDownloading={isDownloading}
          />
        </section>
      </main>
    </div>
  );
}
