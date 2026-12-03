import React, { useEffect, useRef } from 'react';
import { useProcessedAvatar } from '../hooks/useProcessedAvatar';

interface PikachuNoodleCanvasProps {
  eatEnergy: number;
  slurpPhase: number;
  chewPhase: number;
  squash: number;
  bounceY: number;
  tiltDeg: number;
  isTransparent: boolean;
  themeSurface: string;
  themeBorder: string;
  themeText: string;
  themeMuted: string;
  themeBg: string;
}

export const PikachuNoodleCanvas: React.FC<PikachuNoodleCanvasProps> = ({
  eatEnergy,
  slurpPhase,
  chewPhase,
  squash,
  bounceY,
  tiltDeg,
  isTransparent,
  themeSurface,
  themeBorder,
  themeText,
  themeMuted,
  themeBg,
}) => {
  const { avatarUrl, hasError } = useProcessedAvatar();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [imgLoaded, setImgLoaded] = React.useState(false);

  useEffect(() => {
    setImgLoaded(false);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = avatarUrl;
    img.onload = () => {
      imgRef.current = img;
      setImgLoaded(true);
    };
  }, [avatarUrl]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const img = imgRef.current;
    if (!imgLoaded || !canvas || !img || !img.complete || img.naturalWidth === 0) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const cw = canvas.width;
    const ch = canvas.height;
    ctx.clearRect(0, 0, cw, ch);

    const iw = img.naturalWidth;
    const ih = img.naturalHeight;

    // Fit sprite cleanly into canvas with generous headroom for bounce & steam
    const padX = 16;
    const padY = 20;
    const fitScale = Math.min((cw - padX * 2) / iw, (ch - padY * 2) / ih);
    const dw = iw * fitScale;
    const dh = ih * fitScale;
    const dx = (cw - dw) / 2;
    const dy = (ch - dh) / 2 + 8;

    // 1. Draw full base character
    ctx.drawImage(img, dx, dy, dw, dh);

    // 2. Animated noodle slurp + wiggle when eating
    if (eatEnergy > 0.005) {
      const uStart = 0.326;
      const uEnd = 0.408;
      const vStart = 0.396;
      const vEnd = 0.562;

      const srcX = uStart * iw;
      const srcW = (uEnd - uStart) * iw;
      const bandTopV = 0.415;
      const bandLenV = 0.125;

      const dstX = dx + uStart * dw;
      const dstW = (uEnd - uStart) * dw;
      const dstTopY = dy + vStart * dh;
      const dstBotY = dy + vEnd * dh;
      const dstH = dstBotY - dstTopY;

      // Clear & repaint the noodle column with animated upward-scrolling slices
      ctx.save();
      ctx.beginPath();
      ctx.rect(dstX - 4, dstTopY, dstW + 8, dstH);
      ctx.clip();

      // Fill underlying cream/warm backdrop behind wiggling noodles so gaps never appear
      ctx.fillStyle = '#FFF3C4';
      ctx.fillRect(dstX, dstTopY, dstW, dstH);

      const slices = 26;
      const sliceDstH = dstH / slices;
      const scrollNorm = (slurpPhase * 0.35) % 1;

      for (let i = 0; i < slices; i++) {
        const frac = i / slices;
        // Adding scrollNorm makes source move downward => visual noodles move UP into mouth!
        const wrapped = (frac + scrollNorm) % 1;
        const srcY = (bandTopV + wrapped * bandLenV) * ih;
        const srcSliceH = Math.max(2, (bandLenV / slices) * ih);

        const wiggleX =
          Math.sin(frac * 18.0 - slurpPhase * 2.5) * 3.0 * eatEnergy;

        ctx.drawImage(
          img,
          srcX,
          srcY,
          srcW,
          srcSliceH,
          dstX + wiggleX,
          dstTopY + i * sliceDstH,
          dstW,
          sliceDstH + 0.8,
        );
      }
      ctx.restore();

      // 3. Re-layer chopsticks + paw on top with subtle eating bob
      const chopU0 = 0.158;
      const chopU1 = 0.376;
      const chopV0 = 0.456;
      const chopV1 = 0.534;
      const chopBobY = Math.sin(chewPhase) * 3.4 * eatEnergy;

      ctx.drawImage(
        img,
        chopU0 * iw,
        chopV0 * ih,
        (chopU1 - chopU0) * iw,
        (chopV1 - chopV0) * ih,
        dx + chopU0 * dw,
        dy + chopV0 * dh + chopBobY,
        (chopU1 - chopU0) * dw,
        (chopV1 - chopV0) * dh,
      );

      // 4. Mouth chew micro-motion
      const mouthU0 = 0.325;
      const mouthU1 = 0.405;
      const mouthV0 = 0.365;
      const mouthV1 = 0.415;
      const mouthBobY = Math.sin(chewPhase * 2.0) * 1.8 * eatEnergy;

      ctx.drawImage(
        img,
        mouthU0 * iw,
        mouthV0 * ih,
        (mouthU1 - mouthU0) * iw,
        (mouthV1 - mouthV0) * ih,
        dx + mouthU0 * dw,
        dy + mouthV0 * dh + mouthBobY,
        (mouthU1 - mouthU0) * dw,
        (mouthV1 - mouthV0) * dh,
      );

      // 5. Soft rising steam wisps above ramen bowl
      ctx.save();
      for (let s = 0; s < 3; s++) {
        const phase = ((slurpPhase * 0.25 + s * 0.33) % 1);
        const sx = dx + (0.29 + s * 0.045) * dw + Math.sin(phase * 6.28 + s) * 5;
        const sy = dy + (0.50 - phase * 0.14) * dh;
        const alpha = (1 - phase) * eatEnergy * 0.45;
        ctx.strokeStyle = `rgba(255, 255, 255, ${alpha.toFixed(3)})`;
        ctx.lineWidth = 2.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(sx, sy + 8);
        ctx.quadraticCurveTo(sx + 4, sy, sx - 2, sy - 8);
        ctx.stroke();
      }
      ctx.restore();
    }
  }, [avatarUrl, eatEnergy, slurpPhase, chewPhase, themeSurface]);

  if (hasError) {
    return (
      <div
        style={{
          borderColor: themeBorder,
          backgroundColor: themeBg,
          color: themeMuted,
        }}
        className="w-40 h-40 rounded-xl border flex flex-col items-center justify-center text-center p-4 text-xs"
      >
        <span className="font-semibold" style={{ color: themeText }}>
          Pikachu Avatar
        </span>
        <span className="mt-1">Fallback container active</span>
      </div>
    );
  }

  const scaleX = 1 + squash * 0.65;
  const scaleY = Math.max(0.75, 1 - squash);
  const translateY = -bounceY + squash * 14;

  return (
    <canvas
      ref={canvasRef}
      width={384}
      height={328}
      aria-label="Pikachu eating ramen desktop widget character"
      style={{
        transform: `translate3d(0, ${translateY.toFixed(2)}px, 0) rotate(${tiltDeg.toFixed(2)}deg) scale(${scaleX.toFixed(3)}, ${scaleY.toFixed(3)})`,
        transformOrigin: 'center bottom',
        willChange: 'transform',
        filter: isTransparent
          ? 'drop-shadow(0 12px 18px rgba(28, 25, 23, 0.20))'
          : 'none',
      }}
      className="relative z-10 w-[192px] h-[164px] pointer-events-none"
    />
  );
};
