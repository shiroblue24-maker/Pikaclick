export type ThemeKey =
  | 'ramen_cream'
  | 'midnight_slate'
  | 'matcha_desk'
  | 'sunset_warmth';

export type SoundProfile = 'mechanical' | 'soft_pop' | 'retro_chime';

export interface WidgetTheme {
  key: ThemeKey;
  name: string;
  bg: string;
  surface: string;
  border: string;
  accent: string;
  text: string;
  muted: string;
  isDark: boolean;
}

export type EngineRuntime = 'godot4' | 'pygame';

export interface WidgetConfig {
  runtime: EngineRuntime;
  theme: ThemeKey;
  sensitivity: number;
  soundEnabled: boolean;
  soundProfile: SoundProfile;
  alwaysOnTop: boolean;
  transparentMode: boolean;
  launchAtStartup: boolean;
  reactOnKeyRepeat: boolean;
  adaptiveIdleFps: boolean;
}

export interface KeyEventEntry {
  id: number;
  keyLabel: string;
  sourceContext: string;
  handSide: 'L' | 'R';
  latencyMs: number;
  cpsAtTap: number;
  timestamp: string;
}

export interface AnimatorSnapshot {
  cps: number;
  wpmEst: number;
  normalizedSpeed: number;
  energy: number;
  eatEnergy: number;
  slurpPhase: number;
  chewPhase: number;
  squash: number;
  bounceY: number;
  tiltDeg: number;
  totalTaps: number;
  lastKey: string;
  lastLatencyMs: number;
  isIdle: boolean;
  currentFps: number;
}
