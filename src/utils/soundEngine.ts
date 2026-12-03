import type { SoundProfile } from '../types/widget';

class WebSoundEngine {
  private ctx: AudioContext | null = null;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx({ latencyHint: 'interactive' });
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public playTap(profile: SoundProfile, enabled: boolean): void {
    if (!enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;

    if (profile === 'mechanical') {
      const oscClick = ctx.createOscillator();
      const oscThock = ctx.createOscillator();
      const gain = ctx.createGain();

      oscClick.type = 'triangle';
      oscClick.frequency.setValueAtTime(1650, now);
      oscClick.frequency.exponentialRampToValueAtTime(520, now + 0.024);

      oscThock.type = 'sine';
      oscThock.frequency.setValueAtTime(240, now);
      oscThock.frequency.exponentialRampToValueAtTime(95, now + 0.028);

      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);

      oscClick.connect(gain);
      oscThock.connect(gain);
      gain.connect(ctx.destination);

      oscClick.start(now);
      oscThock.start(now);
      oscClick.stop(now + 0.032);
      oscThock.stop(now + 0.032);
      return;
    }

    if (profile === 'soft_pop') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.exponentialRampToValueAtTime(740, now + 0.032);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.16, now + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.038);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      osc.stop(now + 0.04);
      return;
    }

    // retro_chime
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();

    osc1.type = 'square';
    osc1.frequency.setValueAtTime(880, now);
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(1320, now);

    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.046);

    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(ctx.destination);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.048);
    osc2.stop(now + 0.048);
  }
}

export const soundEngine = new WebSoundEngine();
