/**
 * SKYLINE BREACH — 100% Procedural Web Audio API Esports Arcade Synthesizer.
 * Zero external MP3/WAV assets, zero copyright risk, instant low-latency booth feedback.
 */

export class SynthAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  unlock() {
    if (this.muted || typeof window === "undefined") return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window["webkitAudioContext"];
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  _tone(freqStart, freqEnd, duration, type = "sine", gainPeak = 0.14, delay = 0) {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  handleEvent(evt) {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;

    switch (evt.type) {
      case "state_change":
        if (evt.state === "COUNTDOWN") {
          this._tone(440, 440, 0.12, "triangle", 0.14, 0.0);
          this._tone(554, 554, 0.12, "triangle", 0.14, 0.55);
          this._tone(659, 659, 0.14, "triangle", 0.16, 1.1);
          this._tone(880, 1175, 0.28, "sawtooth", 0.14, 1.65);
        }
        break;
      case "target_hit": {
        const pitch = 420 + Math.min(evt.streak || 1, 20) * 28;
        this._tone(pitch, pitch * (evt.isBullseye ? 1.5 : 1.2), 0.11, "triangle", 0.16);
        if (evt.isBullseye) this._tone(pitch * 1.5, pitch * 2.0, 0.14, "sine", 0.12, 0.04);
        break;
      }
      case "armor_hit":
        this._tone(260, 180, 0.09, "square", 0.11);
        break;
      case "decoy_hit":
      case "miss":
        this._tone(190, 95, 0.18, "sawtooth", 0.14);
        break;
      case "phase_change":
        this._tone(330, 660, 0.22, "triangle", 0.16, 0);
        this._tone(495, 990, 0.28, "triangle", 0.15, 0.12);
        break;
      case "boss_gold_window":
        this._tone(1046, 1318, 0.14, "sine", 0.16, 0);
        this._tone(1318, 1568, 0.18, "sine", 0.16, 0.08);
        break;
      case "smite_secured":
        this._tone(140, 45, 0.34, "sine", 0.26, 0);
        this._tone(523, 784, 0.22, "triangle", 0.18, 0.03);
        this._tone(784, 1046, 0.32, "triangle", 0.18, 0.12);
        if (evt.isGodlike) this._tone(1046, 1568, 0.36, "sine", 0.18, 0.22);
        break;
      case "smite_failed":
      case "core_detonated":
      case "defuse_interrupted":
        this._tone(160, 52, 0.32, "sawtooth", 0.18, 0);
        this._tone(120, 48, 0.28, "square", 0.12, 0.06);
        break;
      case "core_armed":
        this._tone(740, 740, 0.09, "square", 0.1, 0);
        this._tone(987, 987, 0.12, "square", 0.11, 0.14);
        break;
      case "defuse_hold_start":
        this._tone(310, 480, 0.12, "sine", 0.09);
        break;
      case "core_defused":
        this._tone(523, 659, 0.18, "triangle", 0.16, 0);
        this._tone(659, 784, 0.18, "triangle", 0.16, 0.09);
        this._tone(784, 1046, 0.34, "triangle", 0.18, 0.18);
        break;
      case "run_complete":
        this._tone(523, 523, 0.15, "triangle", 0.15, 0);
        this._tone(659, 659, 0.15, "triangle", 0.15, 0.12);
        this._tone(784, 784, 0.15, "triangle", 0.15, 0.24);
        this._tone(1046, 1046, 0.42, "triangle", 0.18, 0.36);
        break;
      default:
        break;
    }
  }
}
