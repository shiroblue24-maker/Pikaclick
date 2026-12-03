"""
PikaPulse Desktop Widget — Core Rendering Engine & Global Keyboard Listener
Uses Python + Pygame + pynput for sub-millisecond input reaction and <1% idle CPU.
"""

from __future__ import annotations

import array
import collections
import ctypes
import json
import math
import os
import queue
import sys
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Dict, Optional, Tuple

import pygame
from pynput import keyboard

# ---------------------------------------------------------------------------
# Configuration & Themes
# ---------------------------------------------------------------------------

BASE_DIR = Path(__file__).resolve().parent
CONFIG_PATH = BASE_DIR / "config.json"
DEFAULT_AVATAR_PATH = BASE_DIR / "assets" / "pikachu_ramen.png"

EVT_KEY_TAP = pygame.USEREVENT + 1

THEMES: Dict[str, Dict[str, Tuple[int, int, int]]] = {
    "ramen_cream": {
        "name": "Ramen Cream",
        "bg": (250, 246, 238),
        "surface": (242, 234, 220),
        "border": (222, 208, 186),
        "accent": (234, 88, 12),
        "text": (28, 25, 23),
        "muted": (120, 113, 108),
    },
    "midnight_slate": {
        "name": "Midnight Slate",
        "bg": (24, 24, 27),
        "surface": (39, 39, 42),
        "border": (63, 63, 70),
        "accent": (245, 158, 11),
        "text": (244, 244, 245),
        "muted": (161, 161, 170),
    },
    "matcha_desk": {
        "name": "Matcha Desk",
        "bg": (241, 246, 241),
        "surface": (226, 236, 226),
        "border": (193, 212, 193),
        "accent": (21, 128, 61),
        "text": (20, 34, 24),
        "muted": (87, 108, 92),
    },
    "sunset_warmth": {
        "name": "Sunset Warmth",
        "bg": (255, 247, 237),
        "surface": (254, 235, 214),
        "border": (245, 208, 172),
        "accent": (220, 38, 38),
        "text": (41, 23, 16),
        "muted": (136, 98, 78),
    },
}

DEFAULT_CONFIG = {
    "theme": "ramen_cream",
    "sensitivity": 1.0,
    "sound_enabled": True,
    "sound_profile": "mechanical",
    "always_on_top": True,
    "window_size": [260, 270],
    "idle_timeout_sec": 1.6,
    "active_fps": 60,
    "idle_wait_ms": 250,
    "react_on_key_repeat": False,
}


def load_config() -> dict:
    if CONFIG_PATH.exists():
        try:
            with open(CONFIG_PATH, "r", encoding="utf-8") as f:
                data = json.load(f)
            merged = {**DEFAULT_CONFIG, **data}
            if merged["theme"] not in THEMES:
                merged["theme"] = "ramen_cream"
            return merged
        except (OSError, json.JSONDecodeError):
            pass
    save_config(DEFAULT_CONFIG)
    return dict(DEFAULT_CONFIG)


def save_config(cfg: dict) -> None:
    try:
        with open(CONFIG_PATH, "w", encoding="utf-8") as f:
            json.dump(cfg, f, indent=2)
    except OSError:
        pass


# ---------------------------------------------------------------------------
# Low-Latency Procedural Sound Engine (Zero External Audio Files Required)
# ---------------------------------------------------------------------------


class SoundEngine:
    """Synthesizes crisp PCM tap sounds directly into pygame.mixer buffers."""

    SAMPLE_RATE = 44100

    def __init__(self, enabled: bool = True, profile: str = "mechanical") -> None:
        self.enabled = enabled
        self.profile = profile
        self.available = False
        self.sounds: Dict[str, pygame.mixer.Sound] = {}

        try:
            if not pygame.mixer.get_init():
                pygame.mixer.init(
                    frequency=self.SAMPLE_RATE,
                    size=-16,
                    channels=1,
                    buffer=256,
                )
            self.sounds = {
                "mechanical": self._build_mechanical_click(),
                "soft_pop": self._build_soft_pop(),
                "retro_chime": self._build_retro_chime(),
            }
            self.available = True
        except pygame.error:
            self.available = False

    def _to_sound(self, samples: list[int]) -> pygame.mixer.Sound:
        pcm = array.array("h", samples)
        return pygame.mixer.Sound(buffer=pcm.tobytes())

    def _build_mechanical_click(self) -> pygame.mixer.Sound:
        duration = 0.028
        n = int(self.SAMPLE_RATE * duration)
        samples = []
        for i in range(n):
            t = i / self.SAMPLE_RATE
            env = math.exp(-t * 170.0)
            click = math.sin(2.0 * math.pi * 1650.0 * t) * 0.45
            thock = math.sin(2.0 * math.pi * 240.0 * t) * 0.55
            val = int(max(-1.0, min(1.0, (click + thock) * env * 0.45)) * 32767)
            samples.append(val)
        return self._to_sound(samples)

    def _build_soft_pop(self) -> pygame.mixer.Sound:
        duration = 0.036
        n = int(self.SAMPLE_RATE * duration)
        samples = []
        for i in range(n):
            t = i / self.SAMPLE_RATE
            freq = 420.0 + (t / duration) * 320.0
            env = math.sin(math.pi * (t / duration)) * math.exp(-t * 60.0)
            val = int(math.sin(2.0 * math.pi * freq * t) * env * 0.40 * 32767)
            samples.append(val)
        return self._to_sound(samples)

    def _build_retro_chime(self) -> pygame.mixer.Sound:
        duration = 0.045
        n = int(self.SAMPLE_RATE * duration)
        samples = []
        for i in range(n):
            t = i / self.SAMPLE_RATE
            env = math.exp(-t * 95.0)
            tone = (
                math.sin(2.0 * math.pi * 880.0 * t) * 0.6
                + math.sin(2.0 * math.pi * 1320.0 * t) * 0.4
            )
            val = int(tone * env * 0.30 * 32767)
            samples.append(val)
        return self._to_sound(samples)

    def play_tap(self) -> None:
        if not self.enabled or not self.available:
            return
        snd = self.sounds.get(self.profile) or self.sounds.get("mechanical")
        if snd is not None:
            snd.play()


# ---------------------------------------------------------------------------
# Global Low-Latency Keyboard Listener (pynput -> SimpleQueue + Pygame Event)
# ---------------------------------------------------------------------------


@dataclass(frozen=True, slots=True)
class KeyTapEvent:
    timestamp_ns: int
    key_label: str
    side: int  # -1 left hand, +1 right hand


class GlobalKeyboardMonitor:
    """
    Captures global OS-level keypresses (browser, search bar, terminal, games)
    on a lightweight daemon thread and wakes the Pygame loop via USEREVENT.
    """

    LEFT_HAND_CHARS = set("qwertasdfgzxcvb12345`~!@#$%")

    def __init__(self, react_on_repeat: bool = False) -> None:
        self.react_on_repeat = react_on_repeat
        self.events: queue.SimpleQueue[KeyTapEvent] = queue.SimpleQueue()
        self._pressed: set[str] = set()
        self._listener: Optional[keyboard.Listener] = None
        self._toggle_side = 1

    def start(self) -> None:
        if self._listener is not None:
            return
        self._listener = keyboard.Listener(
            on_press=self._on_press,
            on_release=self._on_release,
        )
        self._listener.daemon = True
        self._listener.start()

    def stop(self) -> None:
        if self._listener is not None:
            self._listener.stop()
            self._listener = None

    @staticmethod
    def _format_key(key: keyboard.Key | keyboard.KeyCode | None) -> str:
        if key is None:
            return "unknown"
        if isinstance(key, keyboard.KeyCode):
            if key.char:
                return key.char.upper()
            return f"VK_{key.vk}"
        return key.name.upper()

    def _infer_side(self, label: str) -> int:
        if len(label) == 1:
            return -1 if label.lower() in self.LEFT_HAND_CHARS else 1
        self._toggle_side *= -1
        return self._toggle_side

    def _on_press(self, key: keyboard.Key | keyboard.KeyCode | None) -> None:
        label = self._format_key(key)
        if not self.react_on_repeat and label in self._pressed:
            return
        self._pressed.add(label)

        tap = KeyTapEvent(
            timestamp_ns=time.perf_counter_ns(),
            key_label=label,
            side=self._infer_side(label),
        )
        self.events.put(tap)

        # Wake Pygame immediately from low-CPU idle wait
        try:
            pygame.event.post(pygame.event.Event(EVT_KEY_TAP))
        except pygame.error:
            pass

    def _on_release(self, key: keyboard.Key | keyboard.KeyCode | None) -> None:
        label = self._format_key(key)
        self._pressed.discard(label)


# ---------------------------------------------------------------------------
# Core Character State & Modular Animation Hook
# ---------------------------------------------------------------------------


@dataclass
class CharacterState:
    """
    Core reactive state passed to the renderer every active frame.
    Future sprite-frame / pose animations can read these values directly.
    """

    cps: float = 0.0
    wpm_est: float = 0.0
    normalized_speed: float = 0.0
    energy: float = 0.0
    squash: float = 0.0
    bounce_y: float = 0.0
    tilt_deg: float = 0.0
    last_side: int = 1
    last_key: str = ""
    total_taps: int = 0
    input_latency_ms: float = 0.0


class CharacterAnimator:
    """
    Updates spring physics & typing speed metrics.
    Keep custom animation logic isolated inside `render_character` so new
    animation states can be swapped in cleanly later.
    """

    def __init__(self, sensitivity: float = 1.0) -> None:
        self.sensitivity = sensitivity
        self.state = CharacterState()
        self._tap_window: collections.deque[float] = collections.deque()

    def register_tap(self, tap: KeyTapEvent, now_sec: float) -> None:
        self._tap_window.append(now_sec)
        self._prune_window(now_sec)

        latency_ms = max(0.0, (time.perf_counter_ns() - tap.timestamp_ns) / 1_000_000.0)
        gain = max(0.2, min(2.5, self.sensitivity))

        self.state.total_taps += 1
        self.state.last_key = tap.key_label
        self.state.last_side = tap.side
        self.state.input_latency_ms = latency_ms

        # Instant impulse for snappy zero-latency feedback
        self.state.energy = min(1.0, self.state.energy + 0.35 * gain)
        self.state.squash = min(0.24, 0.11 * gain)
        self.state.bounce_y = min(18.0, 9.0 * gain)
        self.state.tilt_deg = tap.side * min(9.5, 4.5 * gain)

    def _prune_window(self, now_sec: float) -> None:
        cutoff = now_sec - 1.0
        while self._tap_window and self._tap_window[0] < cutoff:
            self._tap_window.popleft()

    def update(self, dt: float, now_sec: float) -> bool:
        """
        Advances spring decay. Returns True while still visibly animating.
        """
        self._prune_window(now_sec)
        cps = float(len(self._tap_window))
        self.state.cps = cps
        self.state.wpm_est = cps * 12.0
        self.state.normalized_speed = min(1.0, (cps * self.sensitivity) / 10.0)

        decay = math.exp(-13.0 * dt)
        slow_decay = math.exp(-5.0 * dt)

        self.state.squash *= decay
        self.state.bounce_y *= decay
        self.state.tilt_deg *= decay
        self.state.energy *= slow_decay

        is_animating = (
            abs(self.state.squash) > 0.002
            or abs(self.state.bounce_y) > 0.15
            or abs(self.state.tilt_deg) > 0.08
            or self.state.energy > 0.01
            or cps > 0.0
        )
        return is_animating


# ---------------------------------------------------------------------------
# Sprite Loader & Core Widget Renderer
# ---------------------------------------------------------------------------


def load_avatar_surface(path: Path, max_size: Tuple[int, int]) -> pygame.Surface:
    if path.exists():
        raw = pygame.image.load(str(path)).convert_alpha()
    else:
        # Clean fallback avatar if image file is moved
        raw = pygame.Surface((160, 160), pygame.SRCALPHA)
        pygame.draw.circle(raw, (250, 204, 21), (80, 80), 68)
        pygame.draw.circle(raw, (239, 68, 68), (44, 92), 14)
        pygame.draw.circle(raw, (239, 68, 68), (116, 92), 14)

    # Key out near-white studio background so Pikachu integrates into themes
    w, h = raw.get_size()
    cleaned = pygame.Surface((w, h), pygame.SRCALPHA)
    cleaned.blit(raw, (0, 0))
    px = pygame.PixelArray(cleaned)
    for y in range(h):
        for x in range(w):
            c = cleaned.unmap_rgb(px[x, y])
            if c.r > 243 and c.g > 243 and c.b > 243:
                px[x, y] = (255, 255, 255, 0)
            elif c.r > 232 and c.g > 232 and c.b > 232:
                # Feather anti-aliased edge
                alpha = max(0, min(255, int((245 - max(c.r, c.g, c.b)) * 18)))
                px[x, y] = (c.r, c.g, c.b, alpha)
    del px

    scale = min(max_size[0] / w, max_size[1] / h)
    target_size = (max(1, int(w * scale)), max(1, int(h * scale)))
    return pygame.transform.smoothscale(cleaned, target_size)


class WidgetRenderer:
    def __init__(self, width: int, height: int, avatar_path: Path) -> None:
        self.width = width
        self.height = height
        self.base_avatar = load_avatar_surface(avatar_path, (width - 44, height - 74))
        self.font_ui = pygame.font.SysFont("segoeui,sfpro,dejavusans", 12, bold=True)
        self.font_mono = pygame.font.SysFont("consolas,jetbrainsmono,monospace", 11)

    def render(
        self,
        screen: pygame.Surface,
        state: CharacterState,
        theme_key: str,
        sound_enabled: bool,
        is_idle: bool,
    ) -> Dict[str, pygame.Rect]:
        theme = THEMES[theme_key]
        screen.fill(theme["bg"])

        # Outer frame
        outer_rect = pygame.Rect(0, 0, self.width, self.height)
        pygame.draw.rect(screen, theme["surface"], outer_rect, border_radius=18)
        pygame.draw.rect(screen, theme["border"], outer_rect, width=2, border_radius=18)

        # Subtle reactive speed halo behind character
        cx = self.width // 2
        cy = int(self.height * 0.45)
        if state.energy > 0.02:
            halo_radius = int(68 + state.energy * 16)
            halo_surf = pygame.Surface((halo_radius * 2, halo_radius * 2), pygame.SRCALPHA)
            alpha = int(min(90, state.energy * 85))
            pygame.draw.circle(
                halo_surf,
                (*theme["accent"], alpha),
                (halo_radius, halo_radius),
                halo_radius,
            )
            screen.blit(halo_surf, (cx - halo_radius, cy - halo_radius))

        # Core character transform (squash, stretch, tilt, vertical bounce)
        # Future multi-frame / paw-tap animations plug in right here.
        aw, ah = self.base_avatar.get_size()
        scale_x = 1.0 + state.squash * 0.65
        scale_y = max(0.75, 1.0 - state.squash)
        scaled = pygame.transform.smoothscale(
            self.base_avatar,
            (max(1, int(aw * scale_x)), max(1, int(ah * scale_y))),
        )
        rotated = pygame.transform.rotozoom(scaled, -state.tilt_deg, 1.0)
        rect = rotated.get_rect(center=(cx, int(cy - state.bounce_y + state.squash * 18)))
        screen.blit(rotated, rect)

        # Bottom compact HUD strip (CPS bar + toggles)
        hud_y = self.height - 44
        pygame.draw.line(
            screen,
            theme["border"],
            (14, hud_y - 8),
            (self.width - 14, hud_y - 8),
            width=1,
        )

        # Typing speed progress track
        bar_x, bar_y, bar_w, bar_h = 16, hud_y, self.width - 102, 6
        pygame.draw.rect(screen, theme["border"], (bar_x, bar_y + 7, bar_w, bar_h), border_radius=3)
        fill_w = int(bar_w * state.normalized_speed)
        if fill_w > 0:
            pygame.draw.rect(
                screen,
                theme["accent"],
                (bar_x, bar_y + 7, fill_w, bar_h),
                border_radius=3,
            )

        mode_label = "IDLE" if is_idle else f"{state.cps:.0f} CPS"
        info_txt = self.font_mono.render(
            f"{mode_label} · {state.last_key or 'READY'}",
            True,
            theme["muted"],
        )
        screen.blit(info_txt, (16, hud_y + 18))

        # Interactive clickable mute & theme buttons on widget footer
        sound_rect = pygame.Rect(self.width - 76, hud_y + 1, 30, 26)
        theme_rect = pygame.Rect(self.width - 42, hud_y + 1, 28, 26)

        pygame.draw.rect(screen, theme["bg"], sound_rect, border_radius=6)
        pygame.draw.rect(screen, theme["border"], sound_rect, width=1, border_radius=6)
        snd_lbl = self.font_mono.render("SFX" if sound_enabled else "OFF", True, theme["accent"] if sound_enabled else theme["muted"])
        screen.blit(snd_lbl, snd_lbl.get_rect(center=sound_rect.center))

        pygame.draw.rect(screen, theme["bg"], theme_rect, border_radius=6)
        pygame.draw.rect(screen, theme["border"], theme_rect, width=1, border_radius=6)
        pygame.draw.circle(screen, theme["accent"], theme_rect.center, 6)

        return {"sound_btn": sound_rect, "theme_btn": theme_rect}


# ---------------------------------------------------------------------------
# Window Platform Helpers (Always-on-Top + Borderless Dragging)
# ---------------------------------------------------------------------------


def set_always_on_top(enabled: bool) -> None:
    if sys.platform != "win32":
        return
    try:
        hwnd = pygame.display.get_wm_info().get("window")
        if hwnd:
            HWND_TOPMOST = -1
            HWND_NOTOPMOST = -2
            SWP_NOMOVE = 0x0002
            SWP_NOSIZE = 0x0001
            ctypes.windll.user32.SetWindowPos(
                hwnd,
                HWND_TOPMOST if enabled else HWND_NOTOPMOST,
                0,
                0,
                0,
                0,
                SWP_NOMOVE | SWP_NOSIZE,
            )
    except Exception:
        pass


# ---------------------------------------------------------------------------
# Main Application Entrypoint
# ---------------------------------------------------------------------------


def main() -> None:
    pygame.mixer.pre_init(frequency=44100, size=-16, channels=1, buffer=256)
    pygame.init()

    cfg = load_config()
    width, height = cfg["window_size"]
    screen = pygame.display.set_mode((width, height), pygame.NOFRAME)
    pygame.display.set_caption("PikaPulse Widget")
    set_always_on_top(cfg["always_on_top"])

    sound_engine = SoundEngine(
        enabled=cfg["sound_enabled"],
        profile=cfg["sound_profile"],
    )
    animator = CharacterAnimator(sensitivity=cfg["sensitivity"])
    renderer = WidgetRenderer(width, height, DEFAULT_AVATAR_PATH)

    monitor = GlobalKeyboardMonitor(react_on_repeat=cfg["react_on_key_repeat"])
    monitor.start()

    theme_keys = list(THEMES.keys())
    clock = pygame.time.Clock()
    last_time = time.perf_counter()
    active_until = last_time + cfg["idle_timeout_sec"]
    hitboxes: Dict[str, pygame.Rect] = {}

    dragging = False
    drag_offset = (0, 0)
    running = True

    try:
        while running:
            now = time.perf_counter()
            dt = min(0.05, max(0.001, now - last_time))
            last_time = now

            is_idle = now > active_until

            # In IDLE mode, block efficiently via OS event wait -> near 0% CPU
            if is_idle:
                first_event = pygame.event.wait(cfg["idle_wait_ms"])
                events = [first_event] if first_event.type != pygame.NOEVENT else []
                events.extend(pygame.event.get())
            else:
                events = pygame.event.get()

            for ev in events:
                if ev.type == pygame.QUIT:
                    running = False
                elif ev.type == pygame.KEYDOWN and ev.key == pygame.K_ESCAPE:
                    running = False
                elif ev.type == pygame.KEYDOWN and ev.key == pygame.K_m:
                    cfg["sound_enabled"] = not cfg["sound_enabled"]
                    sound_engine.enabled = cfg["sound_enabled"]
                    save_config(cfg)
                    active_until = time.perf_counter() + cfg["idle_timeout_sec"]
                elif ev.type == pygame.MOUSEBUTTONDOWN:
                    if ev.button == 1:
                        if hitboxes.get("sound_btn") and hitboxes["sound_btn"].collidepoint(ev.pos):
                            cfg["sound_enabled"] = not cfg["sound_enabled"]
                            sound_engine.enabled = cfg["sound_enabled"]
                            save_config(cfg)
                        elif hitboxes.get("theme_btn") and hitboxes["theme_btn"].collidepoint(ev.pos):
                            idx = (theme_keys.index(cfg["theme"]) + 1) % len(theme_keys)
                            cfg["theme"] = theme_keys[idx]
                            save_config(cfg)
                        else:
                            dragging = True
                            drag_offset = ev.pos
                        active_until = time.perf_counter() + cfg["idle_timeout_sec"]
                    elif ev.button == 3:
                        idx = (theme_keys.index(cfg["theme"]) + 1) % len(theme_keys)
                        cfg["theme"] = theme_keys[idx]
                        save_config(cfg)
                        active_until = time.perf_counter() + cfg["idle_timeout_sec"]
                elif ev.type == pygame.MOUSEBUTTONUP and ev.button == 1:
                    dragging = False
                elif ev.type == pygame.MOUSEMOTION and dragging and sys.platform == "win32":
                    # Reposition borderless window via Win32 cursor pos
                    pt = ctypes.wintypes.POINT() if hasattr(ctypes, "wintypes") else None
                    if pt is not None:
                        ctypes.windll.user32.GetCursorPos(ctypes.byref(pt))
                        hwnd = pygame.display.get_wm_info().get("window")
                        if hwnd:
                            ctypes.windll.user32.SetWindowPos(
                                hwnd, 0, pt.x - drag_offset[0], pt.y - drag_offset[1], 0, 0, 0x0001 | 0x0004
                            )
                elif ev.type == pygame.MOUSEWHEEL:
                    cfg["sensitivity"] = round(max(0.2, min(2.5, cfg["sensitivity"] + ev.y * 0.1)), 2)
                    animator.sensitivity = cfg["sensitivity"]
                    save_config(cfg)
                    active_until = time.perf_counter() + cfg["idle_timeout_sec"]

            # Drain all pending global keypresses from lock-free queue
            tapped_this_frame = False
            while True:
                try:
                    tap = monitor.events.get_nowait()
                    animator.register_tap(tap, time.perf_counter())
                    tapped_this_frame = True
                except queue.Empty:
                    break

            if tapped_this_frame:
                sound_engine.play_tap()
                active_until = time.perf_counter() + cfg["idle_timeout_sec"]
                is_idle = False

            animating = animator.update(dt, time.perf_counter())
            if animating:
                active_until = max(active_until, time.perf_counter() + 0.15)

            hitboxes = renderer.render(
                screen=screen,
                state=animator.state,
                theme_key=cfg["theme"],
                sound_enabled=cfg["sound_enabled"],
                is_idle=is_idle and not animating,
            )
            pygame.display.flip()

            if not is_idle:
                clock.tick(cfg["active_fps"])
    finally:
        monitor.stop()
        pygame.quit()


if __name__ == "__main__":
    main()
