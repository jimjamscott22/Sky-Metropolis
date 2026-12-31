/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { DisasterType } from '../types';

let audioCtx: AudioContext | null = null;
let isMuted = false;

const getAudioContext = (): AudioContext | null => {
  if (typeof window === 'undefined' || isMuted) return null;
  if (!audioCtx) {
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioContextClass) {
      audioCtx = new AudioContextClass();
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
};

export const setSoundMuted = (muted: boolean) => {
  isMuted = muted;
};

export const getSoundMuted = () => isMuted;

const playTone = (
  freq: number,
  endFreq: number,
  duration: number,
  type: OscillatorType = 'sine',
  gainVal = 0.08,
  delay = 0
) => {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(gainVal, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  } catch {
    // Ignore audio errors if blocked by browser autoplay policy
  }
};

export const playBuildSound = () => {
  playTone(260, 420, 0.11, 'triangle', 0.07);
};

export const playBulldozeSound = () => {
  playTone(150, 55, 0.18, 'sawtooth', 0.06);
};

export const playRepairSound = () => {
  playTone(392, 523.25, 0.12, 'triangle', 0.07, 0);
  playTone(523.25, 659.25, 0.16, 'triangle', 0.07, 0.08);
};

export const playRewardSound = () => {
  playTone(523.25, 523.25, 0.1, 'sine', 0.07, 0);
  playTone(659.25, 659.25, 0.1, 'sine', 0.07, 0.09);
  playTone(783.99, 1046.5, 0.2, 'sine', 0.08, 0.18);
};

export const playDisasterSound = (type: DisasterType) => {
  if (type === 'earthquake' || type === 'meteor') {
    playTone(110, 38, 0.45, 'sawtooth', 0.09, 0);
    playTone(90, 32, 0.5, 'triangle', 0.09, 0.1);
  } else if (type === 'storm') {
    playTone(620, 140, 0.28, 'sawtooth', 0.07, 0);
    playTone(160, 50, 0.35, 'triangle', 0.08, 0.08);
  } else {
    // fire alarm + crackle
    playTone(440, 330, 0.18, 'square', 0.04, 0);
    playTone(440, 330, 0.18, 'square', 0.04, 0.22);
  }
};

export const playPolicySound = (enacting: boolean) => {
  if (enacting) {
    playTone(349.23, 440, 0.1, 'triangle', 0.06, 0);
    playTone(440, 587.33, 0.14, 'triangle', 0.06, 0.07);
  } else {
    playTone(440, 329.63, 0.12, 'triangle', 0.05, 0);
  }
};
