# PikaPulse Desktop Widget (Godot 4) — Zero-Install Edition

A transparent, borderless, always-on-top desktop companion built in **Godot 4.3+** that launches at system startup, can be placed anywhere on your screen, and reacts to every keypress **without requiring Python or external `pip` installs on Windows**.

## How Global Key Detection Works (No Extra Installs)

- **Windows (Zero Setup)**: Automatically runs `hook/win_key_hook.ps1` hidden in the background using Windows' built-in PowerShell + `.NET` `WH_KEYBOARD_LL` OS hook. **No Python, no `pip`, no external tools needed.**
- **Godot 4 .NET Single-EXE Option**: Attach `optional_csharp_hook/Win32GlobalHook.cs` to `Main.tscn` and export with Godot .NET to compile the Windows hook directly inside a single `.exe`.
- **macOS**: Uses built-in Swift `CGEventTap` (`hook/mac_key_hook.swift`). Grant Accessibility permission under **System Settings → Privacy & Security → Accessibility**.
- **Linux**: Falls back to `hook/global_key_bridge.py` (`python3-pynput`).

## Quick Run & Export

1. Open **Godot 4.3+** and **Import** `project.godot`.
2. Press **F5** to launch immediately — start typing anywhere (browser, search bar, desktop) and Pikachu reacts.
3. To build a standalone app (**Project → Export**):
   - Export `PikaPulse.exe`.
   - Keep the `hook/` folder and `widget_settings.cfg` beside `PikaPulse.exe` (or use `Win32GlobalHook.cs` in Godot .NET for a single-file `.exe`).
4. Right-click Pikachu → enable **Launch at System Startup** and **Transparent Mode (No Card)**.

## Built-in Controls

- **Left-click & drag**: Move anywhere on screen (position is saved across reboots)
- **Right-click**: Cycle theme, toggle Transparent Mode, toggle Sound, toggle Always-on-Top, toggle Launch at System Startup, Quit
- **Mouse wheel**: Adjust typing sensitivity (`0.2x` – `2.5x`)
