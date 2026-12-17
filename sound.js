// Small original sound effects generated with the Web Audio API (no downloads).
export default class SoundEffects {
  constructor() {
    this.context = null;
    try { this.muted = localStorage.getItem('quizMasterMuted') === 'true'; }
    catch { this.muted = false; }
  }

  async unlock() {
    if (this.muted) return;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    try {
      if (!this.context) this.context = new AudioContextClass();
      if (this.context.state === 'suspended') await this.context.resume();
    } catch { /* Continue without sound if blocked by the browser. */ }
  }

  setMuted(muted) {
    this.muted = muted;
    try { localStorage.setItem('quizMasterMuted', String(muted)); }
    catch { /* Storage is optional for sound settings. */ }
    if (!muted) this.unlock();
  }

  tone(frequency, startOffset, duration, type = 'sine', volume = 0.11) {
    if (this.muted || !this.context || this.context.state !== 'running') return;
    const now = this.context.currentTime + startOffset;
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    oscillator.connect(gain).connect(this.context.destination);
    oscillator.start(now);
    oscillator.stop(now + duration + 0.02);
  }

  correct() {
    this.tone(523, 0, 0.15);
    this.tone(659, 0.12, 0.16);
    this.tone(784, 0.24, 0.29);
  }

  wrong() {
    this.tone(330, 0, 0.22, 'triangle');
    this.tone(220, 0.17, 0.32, 'triangle');
  }

  timeUp() { this.tone(235, 0, 0.42, 'sawtooth', 0.045); }
}
