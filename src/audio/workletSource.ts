/**
 * AudioWorkletProcessor source string loaded via Blob URL.
 * Implements a zero-latency live console dynamics strip per channel/bus:
 * 1) 2nd-order Butterworth High-Pass Filter (with click-free true bypass)
 * 2) Noise Gate / Expander (Threshold, Range, Attack, Hold, Release, Hysteresis)
 * 3) VCA Compressor / Limiter (Threshold, Ratio, Attack, Release, Soft Knee, Makeup Gain)
 * 4) Real-time metering posted to main thread at ~25 Hz
 */
export const DYNAMICS_WORKLET_SOURCE = `
class ChannelDynamicsProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'hpfEnabled', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'hpfFreq', defaultValue: 80, minValue: 20, maxValue: 400, automationRate: 'k-rate' },

      { name: 'gateEnabled', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'gateThreshold', defaultValue: -50, minValue: -80, maxValue: 0, automationRate: 'k-rate' },
      { name: 'gateRange', defaultValue: -45, minValue: -80, maxValue: 0, automationRate: 'k-rate' },
      { name: 'gateAttackMs', defaultValue: 1.5, minValue: 0.1, maxValue: 50, automationRate: 'k-rate' },
      { name: 'gateHoldMs', defaultValue: 40, minValue: 0, maxValue: 500, automationRate: 'k-rate' },
      { name: 'gateReleaseMs', defaultValue: 150, minValue: 10, maxValue: 1000, automationRate: 'k-rate' },

      { name: 'compEnabled', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'compThreshold', defaultValue: -18, minValue: -60, maxValue: 0, automationRate: 'k-rate' },
      { name: 'compRatio', defaultValue: 3, minValue: 1, maxValue: 20, automationRate: 'k-rate' },
      { name: 'compAttackMs', defaultValue: 10, minValue: 0.1, maxValue: 100, automationRate: 'k-rate' },
      { name: 'compReleaseMs', defaultValue: 120, minValue: 10, maxValue: 1000, automationRate: 'k-rate' },
      { name: 'compKnee', defaultValue: 6, minValue: 0, maxValue: 30, automationRate: 'k-rate' },
      { name: 'compMakeupDb', defaultValue: 0, minValue: 0, maxValue: 24, automationRate: 'k-rate' }
    ];
  }

  constructor() {
    super();
    // HPF state (stereo)
    this.hpfX1 = [0, 0];
    this.hpfX2 = [0, 0];
    this.hpfY1 = [0, 0];
    this.hpfY2 = [0, 0];
    this.lastHpfFreq = -1;
    this.b0 = 1; this.b1 = 0; this.b2 = 0; this.a1 = 0; this.a2 = 0;

    // Gate state
    this.gateEnv = 0;
    this.gateGainLin = 1;
    this.gateHoldCounter = 0;
    this.gateState = 0; // 0 = open, 1 = hold, 2 = closed

    // Comp state
    this.compEnvDb = -90;
    this.compGrDb = 0;

    // Metering accumulators
    this.meterCounter = 0;
    this.meterInterval = Math.floor(sampleRate / 28); // ~28 fps
    this.peakPre = 0;
    this.peakPostGate = 0;
    this.peakPostComp = 0;
    this.minGateGrDb = 0;
    this.minCompGrDb = 0;
  }

  updateHpfCoeffs(freq) {
    const f = Math.max(20, Math.min(400, freq));
    if (Math.abs(f - this.lastHpfFreq) < 0.05) return;
    this.lastHpfFreq = f;
    const w0 = (2 * Math.PI * f) / sampleRate;
    const cosW0 = Math.cos(w0);
    const sinW0 = Math.sin(w0);
    const alpha = sinW0 / (2 * 0.70710678);
    const a0 = 1 + alpha;
    this.b0 = ((1 + cosW0) / 2) / a0;
    this.b1 = (-(1 + cosW0)) / a0;
    this.b2 = ((1 + cosW0) / 2) / a0;
    this.a1 = (-2 * cosW0) / a0;
    this.a2 = (1 - alpha) / a0;
  }

  process(inputs, outputs, parameters) {
    const input = inputs[0];
    const output = outputs[0];
    if (!input || !output || input.length === 0) return true;

    const numChannels = Math.min(input.length, output.length, 2);
    const blockSize = output[0].length;

    const hpfEnabled = parameters.hpfEnabled[0] >= 0.5;
    const hpfFreq = parameters.hpfFreq[0];
    if (hpfEnabled) {
      this.updateHpfCoeffs(hpfFreq);
    }

    const gateEnabled = parameters.gateEnabled[0] >= 0.5;
    const gateThreshDb = parameters.gateThreshold[0];
    const gateCloseThreshDb = gateThreshDb - 4.0; // 4 dB hysteresis
    const gateRangeDb = parameters.gateRange[0];
    const gateMinLin = Math.pow(10, gateRangeDb / 20);
    const gateAtkCoeff = Math.exp(-1 / Math.max(1, (parameters.gateAttackMs[0] * 0.001) * sampleRate));
    const gateRelCoeff = Math.exp(-1 / Math.max(1, (parameters.gateReleaseMs[0] * 0.001) * sampleRate));
    const gateHoldSamples = Math.floor((parameters.gateHoldMs[0] * 0.001) * sampleRate);

    const compEnabled = parameters.compEnabled[0] >= 0.5;
    const compThreshDb = parameters.compThreshold[0];
    const compRatio = Math.max(1, parameters.compRatio[0]);
    const compKnee = Math.max(0, parameters.compKnee[0]);
    const compAtkCoeff = Math.exp(-1 / Math.max(1, (parameters.compAttackMs[0] * 0.001) * sampleRate));
    const compRelCoeff = Math.exp(-1 / Math.max(1, (parameters.compReleaseMs[0] * 0.001) * sampleRate));
    const compMakeupLin = Math.pow(10, parameters.compMakeupDb[0] / 20);

    const inL = input[0];
    const inR = input.length > 1 ? input[1] : input[0];
    const outL = output[0];
    const outR = output.length > 1 ? output[1] : null;

    const detRel = Math.exp(-1 / (0.015 * sampleRate));

    for (let i = 0; i < blockSize; i++) {
      let sL = inL[i];
      let sR = inR[i];

      // Pre-processing peak
      const absPre = Math.max(Math.abs(sL), Math.abs(sR));
      if (absPre > this.peakPre) this.peakPre = absPre;

      // 1) HPF
      if (hpfEnabled) {
        const yL = this.b0 * sL + this.b1 * this.hpfX1[0] + this.b2 * this.hpfX2[0]
                 - this.a1 * this.hpfY1[0] - this.a2 * this.hpfY2[0];
        this.hpfX2[0] = this.hpfX1[0]; this.hpfX1[0] = sL;
        this.hpfY2[0] = this.hpfY1[0]; this.hpfY1[0] = yL;
        sL = yL;

        if (numChannels > 1) {
          const yR = this.b0 * sR + this.b1 * this.hpfX1[1] + this.b2 * this.hpfX2[1]
                   - this.a1 * this.hpfY1[1] - this.a2 * this.hpfY2[1];
          this.hpfX2[1] = this.hpfX1[1]; this.hpfX1[1] = sR;
          this.hpfY2[1] = this.hpfY1[1]; this.hpfY1[1] = yR;
          sR = yR;
        } else {
          sR = sL;
        }
      }

      // 2) Noise Gate
      let gateGrDb = 0;
      if (gateEnabled) {
        const det = Math.max(Math.abs(sL), Math.abs(sR));
        this.gateEnv = det > this.gateEnv ? det : detRel * this.gateEnv + (1 - detRel) * det;
        const levelDb = this.gateEnv > 1e-6 ? 20 * Math.log10(this.gateEnv) : -120;

        if (levelDb >= gateThreshDb) {
          this.gateState = 0; // open
          this.gateHoldCounter = gateHoldSamples;
        } else if (this.gateState === 0 && levelDb >= gateCloseThreshDb) {
          // stay open inside hysteresis band
          this.gateHoldCounter = gateHoldSamples;
        } else if (this.gateHoldCounter > 0) {
          this.gateState = 1; // hold
          this.gateHoldCounter--;
        } else {
          this.gateState = 2; // closed
        }

        const targetGain = this.gateState === 2 ? gateMinLin : 1.0;
        const coeff = targetGain > this.gateGainLin ? gateAtkCoeff : gateRelCoeff;
        this.gateGainLin = coeff * this.gateGainLin + (1 - coeff) * targetGain;
        sL *= this.gateGainLin;
        sR *= this.gateGainLin;
        gateGrDb = this.gateGainLin > 1e-5 ? 20 * Math.log10(this.gateGainLin) : -80;
      } else {
        this.gateGainLin = 1.0;
        this.gateState = 0;
        gateGrDb = 0;
      }
      if (gateGrDb < this.minGateGrDb) this.minGateGrDb = gateGrDb;

      const absPostGate = Math.max(Math.abs(sL), Math.abs(sR));
      if (absPostGate > this.peakPostGate) this.peakPostGate = absPostGate;

      // 3) VCA Compressor
      let compGrDb = 0;
      if (compEnabled) {
        const det = Math.max(Math.abs(sL), Math.abs(sR));
        const inDb = det > 1e-5 ? 20 * Math.log10(det) : -100;

        // Compute static transfer gain reduction
        let targetGrDb = 0;
        const halfKnee = compKnee * 0.5;
        const over = inDb - compThreshDb;

        if (compKnee > 0 && over > -halfKnee && over < halfKnee) {
          const x = over + halfKnee;
          targetGrDb = ((1 / compRatio - 1) * (x * x)) / (2 * compKnee);
        } else if (over >= halfKnee) {
          targetGrDb = over * (1 / compRatio - 1);
        }

        // Smooth GR (targetGrDb is <= 0)
        const coeff = targetGrDb < this.compGrDb ? compAtkCoeff : compRelCoeff;
        this.compGrDb = coeff * this.compGrDb + (1 - coeff) * targetGrDb;
        compGrDb = this.compGrDb;

        const gainLin = Math.pow(10, compGrDb / 20) * compMakeupLin;
        sL *= gainLin;
        sR *= gainLin;
      } else {
        this.compGrDb = 0;
        compGrDb = 0;
      }
      if (compGrDb < this.minCompGrDb) this.minCompGrDb = compGrDb;

      const absPostComp = Math.max(Math.abs(sL), Math.abs(sR));
      if (absPostComp > this.peakPostComp) this.peakPostComp = absPostComp;

      outL[i] = sL;
      if (outR) outR[i] = sR;
    }

    this.meterCounter += blockSize;
    if (this.meterCounter >= this.meterInterval) {
      this.meterCounter = 0;
      this.port.postMessage({
        peakPre: this.peakPre,
        peakPostGate: this.peakPostGate,
        peakPostComp: this.peakPostComp,
        gateGrDb: this.minGateGrDb,
        compGrDb: this.minCompGrDb,
        gateState: this.gateState
      });
      this.peakPre = 0;
      this.peakPostGate = 0;
      this.peakPostComp = 0;
      this.minGateGrDb = 0;
      this.minCompGrDb = 0;
    }

    return true;
  }
}

registerProcessor('channel-dynamics-processor', ChannelDynamicsProcessor);
`;
