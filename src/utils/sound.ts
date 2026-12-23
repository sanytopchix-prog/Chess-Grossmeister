let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioContextClass =
      window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioContextClass) {
      audioCtx = new AudioContextClass();
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(freq: number, duration: number, type: OscillatorType, volume: number, endFreq?: number) {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    const now = ctx.currentTime;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq) {
      osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
    }
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  } catch {
    // Ignore audio errors on restricted browsers
  }
}

export function playChessSound(
  kind:
    | 'move'
    | 'capture'
    | 'check'
    | 'castle'
    | 'promote'
    | 'brilliant'
    | 'great'
    | 'blunder'
    | 'win'
    | 'lose'
    | 'draw'
    | 'puzzle_ok'
    | 'puzzle_fail',
  enabled: boolean
) {
  if (!enabled) return;
  switch (kind) {
    case 'move':
      playTone(190, 0.065, 'triangle', 0.14, 110);
      break;
    case 'capture':
      playTone(270, 0.09, 'square', 0.11, 95);
      break;
    case 'castle':
      playTone(185, 0.06, 'triangle', 0.13, 115);
      setTimeout(() => playTone(230, 0.065, 'triangle', 0.12, 130), 75);
      break;
    case 'promote':
      playTone(440, 0.09, 'triangle', 0.12);
      setTimeout(() => playTone(587.33, 0.11, 'triangle', 0.12), 70);
      setTimeout(() => playTone(880, 0.18, 'sine', 0.11), 140);
      break;
    case 'brilliant':
      playTone(659.25, 0.11, 'sine', 0.12);
      setTimeout(() => playTone(880, 0.13, 'sine', 0.13), 70);
      setTimeout(() => playTone(1174.66, 0.22, 'triangle', 0.11), 145);
      break;
    case 'great':
      playTone(523.25, 0.1, 'sine', 0.11);
      setTimeout(() => playTone(659.25, 0.14, 'triangle', 0.1), 80);
      break;
    case 'blunder':
      playTone(170, 0.16, 'sawtooth', 0.065, 118);
      break;
    case 'check':
      playTone(520, 0.14, 'sine', 0.14, 440);
      break;
    case 'win':
    case 'puzzle_ok':
      playTone(523.25, 0.12, 'triangle', 0.12);
      setTimeout(() => playTone(659.25, 0.14, 'triangle', 0.12), 90);
      setTimeout(() => playTone(783.99, 0.22, 'triangle', 0.13), 180);
      break;
    case 'draw':
      playTone(392.0, 0.18, 'sine', 0.09);
      setTimeout(() => playTone(523.25, 0.24, 'sine', 0.08), 110);
      break;
    case 'lose':
    case 'puzzle_fail':
      playTone(240, 0.14, 'sawtooth', 0.08, 175);
      break;
  }
}
