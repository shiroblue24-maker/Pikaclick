# PikaPulse Desktop Widget (Python + Pygame)

A low-latency, low-CPU desktop companion widget that listens globally to every keypress (including browser inputs and system search bars) and renders reactive character physics using Pygame.

## Quick Start

```bash
python -m venv .venv
# Windows:
.venv\Scripts\activate
# macOS / Linux:
source .venv/bin/activate

pip install -r requirements.txt
python widget.py
```

## Controls Inside the Widget

- **Left-click & drag**: Move the widget window (Windows borderless drag)
- **Right-click / Dot button**: Cycle color themes (`Ramen Cream`, `Midnight Slate`, `Matcha Desk`, `Sunset Warmth`)
- **Mouse wheel**: Adjust typing sensitivity (`0.2x` – `2.5x`)
- **`M` key or `SFX` button**: Toggle synthesized keypress sound effects
- **`Esc`**: Close widget cleanly

## OS Notes for Global Key Listening

- **Windows**: Works immediately in all apps, browsers, and Windows Search.
- **macOS**: Grant Accessibility permissions (`System Settings -> Privacy & Security -> Accessibility`) to your terminal/Python binary so `pynput` can observe global keystrokes.
- **Linux**: Works natively on X11. Under Wayland, run via XWayland or use `evdev` input group permissions.

## Adding Custom Animations Later

All core physics and input timing live in `CharacterState` and `CharacterAnimator`. To swap in custom sprite frames (e.g., chopsticks tap, ear twitch, lightning cheeks), update `WidgetRenderer.render()` in `widget.py` using `state.squash`, `state.last_side`, `state.cps`, and `state.normalized_speed`.
