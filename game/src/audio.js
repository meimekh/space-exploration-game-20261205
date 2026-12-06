// The Kestrel's own voice: every sound is synthesised from oscillators with the Web Audio API, so
// the game ships no audio files and plays nothing over the network. Calls are safe before a user
// gesture and in a headless browser — a closed or absent context simply makes no sound.

export function createAudio() {
  let context = null;

  function ensure() {
    if (context) return context;
    try {
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtor) return null;
      context = new AudioCtor();
    } catch {
      context = null;
    }
    return context;
  }

  /** One note: a short envelope, optionally sliding in pitch as it rings out. */
  function note(frequency, seconds, type, gain, slide) {
    const ctx = ensure();
    if (!ctx) return;
    try {
      const oscillator = ctx.createOscillator();
      const envelope = ctx.createGain();
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(frequency, ctx.currentTime);
      if (slide) {
        oscillator.frequency.exponentialRampToValueAtTime(Math.max(40, frequency * slide), ctx.currentTime + seconds);
      }
      envelope.gain.setValueAtTime(0.0001, ctx.currentTime);
      envelope.gain.exponentialRampToValueAtTime(gain, ctx.currentTime + 0.02);
      envelope.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + seconds);
      oscillator.connect(envelope).connect(ctx.destination);
      oscillator.start();
      oscillator.stop(ctx.currentTime + seconds + 0.03);
    } catch {
      // A sound device that will not play: silence is never a bug here.
    }
  }

  return {
    /** Called on launch, so the context is running when the first key is pressed. */
    resume() {
      const ctx = ensure();
      if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    scan() {
      note(540, 0.2, 'sine', 0.05, 2.4);
    },
    chart() {
      note(900, 0.1, 'triangle', 0.045, 1.3);
    },
    salvage() {
      note(240, 0.26, 'square', 0.05, 2.0);
    },
    jump() {
      note(160, 0.7, 'sawtooth', 0.05, 4);
    },
    warn() {
      note(220, 0.34, 'square', 0.045, 0.75);
    },
  };
}
