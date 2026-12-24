// Bespoke subtle Web Audio API synthesizer for HZ Life OS sound identity

let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export type SoundCue = 'complete' | 'habit' | 'undo' | 'pomodoro' | 'click' | 'paper';

export function playLifeOsSound(cue: SoundCue, enabled: boolean): void {
  if (!enabled) return;
  const ctx = getCtx();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    if (cue === 'paper') {
      // Realistic multi-stage book page flip: soft pink-filtered paper lift + airy arc + gentle settle
      const sr = ctx.sampleRate;
      const duration = 0.34;
      const len = Math.floor(sr * duration);
      const buffer = ctx.createBuffer(1, len, sr);
      const out = buffer.getChannelData(0);

      // Paul Kellet pink-noise filter for natural organic paper fiber texture (no harsh white-noise hiss)
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len;
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.095;
        b6 = white * 0.115926;

        // 3 natural physical envelopes: finger lift (0..0.18), smooth page sweep (0.12..0.78), soft paper settle (0.72..1.0)
        const lift = t < 0.2 ? Math.sin((t / 0.2) * Math.PI) * 0.42 : 0;
        const sweep = t > 0.1 && t < 0.82 ? Math.sin(((t - 0.1) / 0.72) * Math.PI) ** 1.35 * 1.0 : 0;
        const settle = t > 0.7 ? Math.sin(((t - 0.7) / 0.3) * Math.PI) ** 1.8 * 0.48 : 0;
        out[i] = pink * (lift + sweep + settle);
      }

      const src = ctx.createBufferSource();
      src.buffer = buffer;

      // Warm resonant paper-body bandpass + gentle high-frequency rolloff
      const body = ctx.createBiquadFilter();
      body.type = 'bandpass';
      body.frequency.setValueAtTime(1650, now);
      body.frequency.exponentialRampToValueAtTime(1150, now + 0.11);
      body.frequency.exponentialRampToValueAtTime(520, now + duration);
      body.Q.value = 0.85;

      const soften = ctx.createBiquadFilter();
      soften.type = 'lowpass';
      soften.frequency.setValueAtTime(2800, now);
      soften.frequency.exponentialRampToValueAtTime(1200, now + duration);

      const volume = ctx.createGain();
      volume.gain.setValueAtTime(0.001, now);
      volume.gain.linearRampToValueAtTime(0.32, now + 0.045);
      volume.gain.setValueAtTime(0.32, now + 0.22);
      volume.gain.exponentialRampToValueAtTime(0.001, now + duration);

      src.connect(body).connect(soften).connect(volume).connect(ctx.destination);
      src.start(now);
      return;
    }
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (cue === 'complete') {
      // Crisp ascending two-note crystal chime
      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, now); // D5
      osc.frequency.setValueAtTime(880, now + 0.08); // A5
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.09, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.start(now);
      osc.stop(now + 0.3);
    } else if (cue === 'habit') {
      // Soft marimba-like pop
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.exponentialRampToValueAtTime(783.99, now + 0.1);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.08, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      osc.start(now);
      osc.stop(now + 0.22);
    } else if (cue === 'undo') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.exponentialRampToValueAtTime(329.63, now + 0.14);
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.start(now);
      osc.stop(now + 0.18);
    } else if (cue === 'pomodoro') {
      // Gentle resonant meditation bell
      osc.type = 'sine';
      osc.frequency.setValueAtTime(659.25, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.11, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.7);
      osc.start(now);
      osc.stop(now + 0.72);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(480, now);
      gain.gain.setValueAtTime(0.025, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
      osc.start(now);
      osc.stop(now + 0.06);
    }
  } catch {
    // Ignore autoplay errors gracefully
  }
}
