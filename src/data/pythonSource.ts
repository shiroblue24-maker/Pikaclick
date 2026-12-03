import JSZip from 'jszip';
import widgetPyRaw from '../../python_widget/widget.py?raw';
import requirementsTxtRaw from '../../python_widget/requirements.txt?raw';
import readmeMdRaw from '../../python_widget/README.md?raw';
import type { WidgetConfig } from '../types/widget';

export const PYTHON_WIDGET_FILES = {
  'widget.py': widgetPyRaw,
  'requirements.txt': requirementsTxtRaw,
  'README.md': readmeMdRaw,
} as const;

export function generateConfigJson(config: WidgetConfig): string {
  return JSON.stringify(
    {
      theme: config.theme,
      sensitivity: Number(config.sensitivity.toFixed(2)),
      sound_enabled: config.soundEnabled,
      sound_profile: config.soundProfile,
      always_on_top: config.alwaysOnTop,
      window_size: [260, 270],
      idle_timeout_sec: 1.6,
      active_fps: 60,
      idle_wait_ms: config.adaptiveIdleFps ? 250 : 16,
      react_on_key_repeat: config.reactOnKeyRepeat,
    },
    null,
    2,
  );
}

export async function downloadWidgetBundle(config: WidgetConfig): Promise<void> {
  const zip = new JSZip();
  const root = zip.folder('pikapulse_widget');
  if (!root) return;

  root.file('widget.py', widgetPyRaw);
  root.file('requirements.txt', requirementsTxtRaw);
  root.file('README.md', readmeMdRaw);
  root.file('config.json', generateConfigJson(config));

  try {
    const response = await fetch('/assets/aistudio/image_9b2b99e2.png');
    if (response.ok) {
      const imageBlob = await response.blob();
      const assetsFolder = root.folder('assets');
      assetsFolder?.file('pikachu_ramen.png', imageBlob);
    }
  } catch {
    // Proceed cleanly even if asset fetch is unavailable
  }

  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'pikapulse_widget_python.zip';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
