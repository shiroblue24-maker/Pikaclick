import JSZip from 'jszip';
import projectGodotRaw from '../../godot_widget/project.godot?raw';
import mainTscnRaw from '../../godot_widget/scenes/Main.tscn?raw';
import widgetControllerGdRaw from '../../godot_widget/scripts/widget_controller.gd?raw';
import settingsWindowGdRaw from '../../godot_widget/scripts/settings_window.gd?raw';
import startupManagerGdRaw from '../../godot_widget/scripts/startup_manager.gd?raw';
import whiteKeyShaderRaw from '../../godot_widget/shaders/white_key.gdshader?raw';
import winKeyHookPs1Raw from '../../godot_widget/hook/win_key_hook.ps1?raw';
import macKeyHookSwiftRaw from '../../godot_widget/hook/mac_key_hook.swift?raw';
import globalKeyBridgePyRaw from '../../godot_widget/hook/global_key_bridge.py?raw';
import win32GlobalHookCsRaw from '../../godot_widget/optional_csharp_hook/Win32GlobalHook.cs?raw';
import godotReadmeRaw from '../../godot_widget/README.md?raw';
import type { WidgetConfig } from '../types/widget';

export const GODOT_WIDGET_FILES = {
  'widget_controller.gd': widgetControllerGdRaw,
  'settings_window.gd': settingsWindowGdRaw,
  'startup_manager.gd': startupManagerGdRaw,
  'white_key.gdshader': whiteKeyShaderRaw,
  'win_key_hook.ps1': winKeyHookPs1Raw,
  'mac_key_hook.swift': macKeyHookSwiftRaw,
  'Win32GlobalHook.cs': win32GlobalHookCsRaw,
  'global_key_bridge.py': globalKeyBridgePyRaw,
  'project.godot': projectGodotRaw,
  'Main.tscn': mainTscnRaw,
  'README.md': godotReadmeRaw,
} as const;

export function generateGodotSettingsCfg(config: WidgetConfig): string {
  return `[widget]
theme="${config.theme}"
sensitivity=${config.sensitivity.toFixed(2)}
sound_enabled=${config.soundEnabled ? 'true' : 'false'}
sound_profile="${config.soundProfile}"
transparent_mode=${config.transparentMode ? 'true' : 'false'}
always_on_top=${config.alwaysOnTop ? 'true' : 'false'}
launch_at_startup=${config.launchAtStartup ? 'true' : 'false'}
`;
}

export async function downloadGodotBundle(config: WidgetConfig): Promise<void> {
  const zip = new JSZip();
  const root = zip.folder('pikapulse_godot4_widget');
  if (!root) return;

  root.file('project.godot', projectGodotRaw);
  root.file('README.md', godotReadmeRaw);
  root.file('widget_settings.cfg', generateGodotSettingsCfg(config));
  root.folder('scenes')?.file('Main.tscn', mainTscnRaw);
  root.folder('scripts')?.file('widget_controller.gd', widgetControllerGdRaw);
  root.folder('scripts')?.file('settings_window.gd', settingsWindowGdRaw);
  root.folder('scripts')?.file('startup_manager.gd', startupManagerGdRaw);
  root.folder('shaders')?.file('white_key.gdshader', whiteKeyShaderRaw);
  const hookFolder = root.folder('hook');
  hookFolder?.file('win_key_hook.ps1', winKeyHookPs1Raw);
  hookFolder?.file('mac_key_hook.swift', macKeyHookSwiftRaw);
  hookFolder?.file('global_key_bridge.py', globalKeyBridgePyRaw);
  root.folder('optional_csharp_hook')?.file('Win32GlobalHook.cs', win32GlobalHookCsRaw);

  try {
    const response = await fetch('/assets/aistudio/image_9b2b99e2.png');
    if (response.ok) {
      const imageBlob = await response.blob();
      root.folder('assets')?.file('pikachu_ramen.png', imageBlob);
    }
  } catch {
    // Proceed cleanly even if asset fetch fails
  }

  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'pikapulse_godot4_widget.zip';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
