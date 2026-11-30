// Every sound in Emberfall Vale is synthesized with WebAudio: no audio
// files, no network. A tiny synth builds one-shots (chop, pickup, bite,
// craft) and a quiet ambient bed (pad chords + fire crackle) that starts
// on the first user gesture, since browsers gate audio behind one.
export class SoundBank {
  constructor() {
    this.context = null;
    this.master = null;
    this.musicGain = null;
    this.muted = false;
    this.crackleTimer = null;
    this.padTimer = null;
    this.padStep = 0;
  }

  // Browsers only let audio start after a gesture; call from any click
  // or key press and the bank wakes up exactly once.
  unlock() {
    if (this.context) {
      if (this.context.state === 'suspended') void this.context.resume();
      return;
    }
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    this.context = new AudioContext();
    this.master = this.context.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(this.context.destination);
    this.musicGain = this.context.createGain();
    this.musicGain.gain.value = 0.16;
    this.musicGain.connect(this.master);
    this.startAmbience();
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.5;
  }

  // A short oscillator blip with a pitch slide and a quick fade.
  tone(freqFrom, freqTo, seconds, type, volume) {
    if (!this.context) return;
    const now = this.context.currentTime;
    const osc = this.context.createOscillator();
    const gain = this.context.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freqFrom, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqTo), now + seconds);
    gain.gain.setValueAtTime(volume || 0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + seconds);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + seconds + 0.02);
  }

  // Filtered noise burst: the thock of an axe, the crunch of a bite.
  noise(seconds, filterFreq, volume, type) {
    if (!this.context) return;
    const now = this.context.currentTime;
    const length = Math.max(1, Math.floor(this.context.sampleRate * seconds));
    const buffer = this.context.createBuffer(1, length, this.context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    const filter = this.context.createBiquadFilter();
    filter.type = type || 'lowpass';
    filter.frequency.value = filterFreq;
    const gain = this.context.createGain();
    gain.gain.setValueAtTime(volume || 0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + seconds);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    source.start(now);
    source.stop(now + seconds);
  }

  chop() {
    this.noise(0.09, 900, 0.35);
    this.tone(180, 90, 0.08, 'triangle', 0.18);
  }

  mine() {
    this.noise(0.07, 2400, 0.3, 'highpass');
    this.tone(320, 140, 0.07, 'square', 0.1);
  }

  pickup() {
    this.tone(660, 990, 0.12, 'sine', 0.2);
  }

  craft() {
    this.tone(392, 392, 0.09, 'triangle', 0.2);
    window.setTimeout(() => this.tone(523, 523, 0.12, 'triangle', 0.2), 90);
    window.setTimeout(() => this.tone(659, 659, 0.16, 'triangle', 0.2), 180);
  }

  eat() {
    this.noise(0.12, 700, 0.25);
    this.tone(300, 520, 0.1, 'sine', 0.14);
  }

  hurt() {
    this.tone(220, 70, 0.25, 'sawtooth', 0.28);
    this.noise(0.15, 500, 0.2);
  }

  growl() {
    this.tone(90, 55, 0.5, 'sawtooth', 0.16);
    this.tone(65, 40, 0.55, 'square', 0.08);
  }

  howl() {
    this.tone(420, 640, 0.7, 'sine', 0.1);
    this.tone(640, 380, 0.9, 'sine', 0.09);
  }

  wolfFlee() {
    this.tone(500, 900, 0.18, 'sine', 0.12);
  }

  dayChime() {
    [523, 659, 784].forEach((freq, i) => {
      window.setTimeout(() => this.tone(freq, freq, 0.35, 'sine', 0.14), i * 130);
    });
  }

  nightChime() {
    [392, 311, 233].forEach((freq, i) => {
      window.setTimeout(() => this.tone(freq, freq, 0.4, 'sine', 0.12), i * 150);
    });
  }

  gameOver() {
    [330, 262, 196, 131].forEach((freq, i) => {
      window.setTimeout(() => this.tone(freq, freq, 0.5, 'triangle', 0.16), i * 220);
    });
  }

  // The ambient bed: slow pad chords drifting under the game, plus a
  // soft crackle whenever a campfire is lit. Both run on timers so the
  // music never needs a looped file.
  startAmbience() {
    if (this.padTimer) return;
    const chords = [
      [196.0, 246.9, 293.7],
      [174.6, 220.0, 261.6],
      [146.8, 220.0, 293.7],
      [164.8, 246.9, 329.6],
    ];
    this.padTimer = window.setInterval(() => {
      if (!this.context || this.muted) return;
      const chord = chords[this.padStep % chords.length];
      this.padStep += 1;
      const now = this.context.currentTime;
      for (const freq of chord) {
        const osc = this.context.createOscillator();
        const gain = this.context.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.05, now + 1.2);
        gain.gain.linearRampToValueAtTime(0.0001, now + 3.6);
        osc.connect(gain);
        gain.connect(this.musicGain);
        osc.start(now);
        osc.stop(now + 3.8);
      }
    }, 3200);
  }

  crackle() {
    if (!this.context) return;
    this.noise(0.05, 1800, 0.08, 'bandpass');
  }
}
