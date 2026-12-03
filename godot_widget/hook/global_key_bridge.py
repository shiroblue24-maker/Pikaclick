"""
Lightweight OS-wide keyboard hook bridge for Godot 4 (UDP 127.0.0.1:47821).
Captures every keypress globally (browser, search bar, games, IDE) and forwards
minimal JSON packets to Godot with sub-millisecond latency.
"""

from __future__ import annotations

import argparse
import json
import os
import socket
import sys
import threading
import time
from pynput import keyboard

UDP_HOST = "127.0.0.1"
UDP_PORT = 47821


def format_key(key: keyboard.Key | keyboard.KeyCode | None) -> str:
    if key is None:
        return "KEY"
    if isinstance(key, keyboard.KeyCode):
        return key.char.upper() if key.char else f"VK_{key.vk}"
    return key.name.upper()


def is_pid_alive(pid: int) -> bool:
    if pid <= 0:
        return True
    try:
        os.kill(pid, 0)
        return True
    except OSError:
        return False


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--parent-pid", type=int, default=0)
    args = parser.parse_args()

    sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    pressed: set[str] = set()

    def on_press(key: keyboard.Key | keyboard.KeyCode | None) -> None:
        label = format_key(key)
        if label in pressed:
            return
        pressed.add(label)
        payload = json.dumps({"key": label}).encode("utf-8")
        try:
            sock.sendto(payload, (UDP_HOST, UDP_PORT))
        except OSError:
            pass

    def on_release(key: keyboard.Key | keyboard.KeyCode | None) -> None:
        pressed.discard(format_key(key))

    listener = keyboard.Listener(on_press=on_press, on_release=on_release)
    listener.start()

    try:
        while listener.running:
            if args.parent_pid > 0 and not is_pid_alive(args.parent_pid):
                break
            time.sleep(1.0)
    except KeyboardInterrupt:
        pass
    finally:
        listener.stop()
        sock.close()


if __name__ == "__main__":
    main()
