import { NoteData, ScaleType, KeySignature } from '../types';

export const A4 = 440;
export const C0 = A4 * Math.pow(2, -4.75);
export const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

/**
 * Calculates the Root Mean Square (RMS) of the audio buffer to determine volume.
 */
export const getRMS = (buffer: Float32Array): number => {
  let sum = 0;
  for (let i = 0; i < buffer.length; i++) {
    sum += buffer[i] * buffer[i];
  }
  return Math.sqrt(sum / buffer.length);
};

/**
 * Autocorrelation algorithm to detect pitch.
 * Simple but effective for monophonic voice in browser.
 */
export const autoCorrelate = (buffer: Float32Array, sampleRate: number): number => {
  // 1. RMS Threshold to ignore silence/noise
  const SIZE = buffer.length;
  const rms = getRMS(buffer);
  
  if (rms < 0.01) { // Noise gate
    return -1;
  }

  // 2. Find range of correlations
  let r1 = 0, r2 = SIZE - 1;
  const thres = 0.2;
  
  for (let i = 0; i < SIZE / 2; i++) {
    if (Math.abs(buffer[i]) < thres) { r1 = i; break; }
  }
  for (let i = 1; i < SIZE / 2; i++) {
    if (Math.abs(buffer[SIZE - i]) < thres) { r2 = SIZE - i; break; }
  }

  const buffer2 = buffer.slice(r1, r2);
  const c = new Array(buffer2.length).fill(0);
  
  for (let i = 0; i < buffer2.length; i++) {
    for (let j = 0; j < buffer2.length - i; j++) {
      c[i] = c[i] + buffer2[j] * buffer2[j + i];
    }
  }

  let d = 0;
  while (c[d] > c[d + 1]) d++;
  let maxval = -1, maxpos = -1;
  
  for (let i = d; i < buffer2.length; i++) {
    if (c[i] > maxval) {
      maxval = c[i];
      maxpos = i;
    }
  }
  
  let T0 = maxpos;

  // Parabolic interpolation for higher precision
  const x1 = c[T0 - 1];
  const x2 = c[T0];
  const x3 = c[T0 + 1];
  const a = (x1 + x3 - 2 * x2) / 2;
  const b = (x3 - x1) / 2;
  if (a) T0 = T0 - b / (2 * a);

  return sampleRate / T0;
};

/**
 * Converts frequency to NoteData
 */
export const getNoteFromFrequency = (frequency: number): NoteData => {
  const noteNum = 12 * (Math.log(frequency / 440) / Math.log(2));
  const midiNumber = Math.round(noteNum) + 69;
  
  const noteNameIndex = midiNumber % 12;
  const noteName = NOTE_NAMES[noteNameIndex];
  const octave = Math.floor(midiNumber / 12) - 1;
  
  // Calculate how far off we are from the "perfect" pitch of this note
  const perfectFreq = 440 * Math.pow(2, (midiNumber - 69) / 12);
  const cents = Math.floor(1200 * Math.log(frequency / perfectFreq) / Math.log(2));

  return {
    noteName,
    octave,
    frequency,
    centsOff: cents,
    midiNumber
  };
};

/**
 * The "Auto-Tune" Logic.
 * Snaps the detected note to the nearest allowed note in the scale/key.
 */
export const getTargetNote = (
  detectedMidi: number, 
  scale: ScaleType, 
  key: KeySignature
): NoteData => {
  const keyIndex = NOTE_NAMES.indexOf(key);
  
  // Define intervals for scales
  let intervals: number[] = [];
  switch (scale) {
    case ScaleType.MAJOR: intervals = [0, 2, 4, 5, 7, 9, 11]; break;
    case ScaleType.MINOR: intervals = [0, 2, 3, 5, 7, 8, 10]; break;
    case ScaleType.PENTATONIC_MAJOR: intervals = [0, 2, 4, 7, 9]; break;
    case ScaleType.PENTATONIC_MINOR: intervals = [0, 3, 5, 7, 10]; break;
    case ScaleType.CHROMATIC: default: intervals = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]; break;
  }

  // Generate allowed midi numbers relative to key
  // We check the current octave and adjacent octaves to find nearest
  const currentOctaveBase = Math.floor(detectedMidi / 12) * 12;
  
  let closestMidi = -1;
  let minDiff = Infinity;

  // Check 3 octaves to be safe
  for (let oct = -1; oct <= 1; oct++) {
    const base = currentOctaveBase + (oct * 12);
    for (const interval of intervals) {
      const allowedMidi = base + ((keyIndex + interval) % 12);
      const diff = Math.abs(detectedMidi - allowedMidi);
      if (diff < minDiff) {
        minDiff = diff;
        closestMidi = allowedMidi;
      }
    }
  }

  // Get frequency of the target MIDI note
  const targetFreq = 440 * Math.pow(2, (closestMidi - 69) / 12);
  
  const noteNameIndex = closestMidi % 12;
  
  return {
    noteName: NOTE_NAMES[noteNameIndex],
    octave: Math.floor(closestMidi / 12) - 1,
    frequency: targetFreq,
    centsOff: 0, // Target is perfect pitch
    midiNumber: closestMidi
  };
};