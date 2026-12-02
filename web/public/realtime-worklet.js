/* Mono PCM16 at 24 kHz, in 20 ms frames. */
const FRAME_SAMPLES = 480;
const OPEN_RMS = 0.025;
const CLOSE_RMS = 0.015;
const HOLD_FRAMES = 8;

class RealtimeCapture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.frame = new ArrayBuffer(FRAME_SAMPLES * 2);
    this.view = new DataView(this.frame);
    this.offset = 0;
    this.energy = 0;
    this.peak = 0;
    this.hold = 0;
  }

  emitFrame() {
    const rms = Math.sqrt(this.energy / FRAME_SAMPLES);
    const threshold = this.hold > 0 ? CLOSE_RMS : OPEN_RMS;
    if (rms >= threshold) {
      this.hold = HOLD_FRAMES;
    } else if (this.hold > 0) {
      this.hold--;
    } else {
      // Keep the audio clock moving so server-side turn detection sees silence.
      new Uint8Array(this.frame).fill(0);
      this.peak = 0;
    }
    this.port.postMessage({ pcm: this.frame, peak: this.peak }, [this.frame]);
    this.frame = new ArrayBuffer(FRAME_SAMPLES * 2);
    this.view = new DataView(this.frame);
    this.offset = 0;
    this.energy = 0;
    this.peak = 0;
  }

  process(inputs) {
    const channels = inputs[0];
    if (!channels?.length) return true;
    for (let i = 0; i < channels[0].length; i++) {
      let value = 0;
      for (const channel of channels) value += channel[i] / channels.length;
      this.energy += value * value;
      this.peak = Math.max(this.peak, Math.abs(value));
      const sample = Math.max(-32768, Math.min(32767, Math.round(value * 32768)));
      this.view.setInt16(this.offset * 2, sample, true);
      if (++this.offset === FRAME_SAMPLES) this.emitFrame();
    }
    return true;
  }
}
registerProcessor('momo-realtime', RealtimeCapture);
