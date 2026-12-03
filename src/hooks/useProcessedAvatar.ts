import { useEffect, useState } from 'react';

const RAW_AVATAR_URL = '/assets/aistudio/image_9b2b99e2.png';

export function useProcessedAvatar(): {
  avatarUrl: string;
  hasError: boolean;
} {
  const [avatarUrl, setAvatarUrl] = useState<string>(RAW_AVATAR_URL);
  const [hasError, setHasError] = useState<boolean>(false);

  useEffect(() => {
    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = RAW_AVATAR_URL;

    img.onload = () => {
      if (cancelled) return;
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        ctx.drawImage(img, 0, 0);
        const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const data = frame.data;

        for (let i = 0; i < data.length; i += 4) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const minChannel = Math.min(r, g, b);

          // Remove pure/near-white studio backdrop while keeping warm cream highlights inside Pikachu
          if (r > 245 && g > 245 && b > 245) {
            data[i + 3] = 0;
          } else if (minChannel > 234) {
            const alpha = Math.max(0, Math.min(255, Math.round((247 - minChannel) * 19)));
            data[i + 3] = Math.min(data[i + 3], alpha);
          }
        }

        ctx.putImageData(frame, 0, 0);
        const processed = canvas.toDataURL('image/png');
        if (!cancelled) {
          setAvatarUrl(processed);
        }
      } catch {
        // Fallback silently to raw image URL
      }
    };

    img.onerror = () => {
      if (!cancelled) {
        setHasError(true);
      }
    };

    return () => {
      cancelled = true;
    };
  }, []);

  return { avatarUrl, hasError };
}
