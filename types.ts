export interface NoteData {
  noteName: string; // e.g., "C", "F#"
  octave: number;   // e.g., 4
  frequency: number; // e.g., 440.00
  centsOff: number; // -50 to +50
  midiNumber: number;
}

export enum ScaleType {
  CHROMATIC = 'Chromatic',
  MAJOR = 'Major',
  MINOR = 'Minor',
  PENTATONIC_MAJOR = 'Major Pentatonic',
  PENTATONIC_MINOR = 'Minor Pentatonic'
}

export enum KeySignature {
  C = 'C',
  CSharp = 'C#',
  D = 'D',
  DSharp = 'D#',
  E = 'E',
  F = 'F',
  FSharp = 'F#',
  G = 'G',
  GSharp = 'G#',
  A = 'A',
  ASharp = 'A#',
  B = 'B'
}

export interface TunerState {
  isListening: boolean;
  detectedFreq: number;
  detectedNote: NoteData | null;
  targetNote: NoteData | null; // The "Auto-Tuned" note
  rms: number; // Volume level 0-1
}