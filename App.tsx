import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Square, Mic, AlertCircle, CheckCircle, XCircle } from 'lucide-react';
import { autoCorrelate, getNoteFromFrequency, getTargetNote } from './utils/audioProcessing';
import { TunerState, ScaleType, KeySignature } from './types';
import Visualizer from './components/Visualizer';
import Gauge from './components/Gauge';

const App: React.FC = () => {
  // Audio Context Refs
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const requestRef = useRef<number>();

  // State
  const [error, setError] = useState<string | null>(null);
  const [permissionStatus, setPermissionStatus] = useState<'unknown' | 'granted' | 'denied'>('unknown');
  
  const [tunerState, setTunerState] = useState<TunerState>({
    isListening: false,
    detectedFreq: 0,
    detectedNote: null,
    targetNote: null,
    rms: 0,
  });

  const [settings, setSettings] = useState({
    scale: ScaleType.CHROMATIC,
    key: KeySignature.C,
    correctionEnabled: true,
    correctionSpeed: 50, // simulated speed visual
  });

  // Dedicated permission check function
  const checkPermissions = async () => {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      setPermissionStatus('granted');
      // Stop tracks immediately as this is just a check
      stream.getTracks().forEach(track => track.stop());
    } catch (err: any) {
      setPermissionStatus('denied');
      console.error("Permission check failed:", err);
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        setError("Access denied. Please check your browser settings.");
      } else if (err.name === 'NotFoundError') {
        setError("No microphone found.");
      } else {
        setError(`Error: ${err.message}`);
      }
    }
  };

  const startAudio = async () => {
    setError(null);
    try {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      const audioCtx = new AudioContextClass();

      // CRITICAL FOR MOBILE: 
      // Browsers (especially iOS Safari) start AudioContext in 'suspended' state.
      // We must resume it explicitly during this user-initiated event.
      if (audioCtx.state === 'suspended') {
        await audioCtx.resume();
      }

      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 2048; // Higher FFT size = better resolution for low notes
      analyser.smoothingTimeConstant = 0.8;

      let stream: MediaStream;

      try {
        // Attempt 1: Raw Audio (Best for Pitch Detection)
        stream = await navigator.mediaDevices.getUserMedia({ 
          audio: { 
            echoCancellation: false, 
            autoGainControl: false,
            noiseSuppression: false,
            channelCount: 1
          } 
        });
        console.log("Using raw audio constraints.");
      } catch (e) {
        console.warn("Raw audio constraints failed, trying standard mobile config.", e);
        try {
           // Attempt 2: Standard (Works on most mobile devices)
           stream = await navigator.mediaDevices.getUserMedia({ 
             audio: {
               echoCancellation: true, // Often required on mobile to prevent feedback
             } 
           });
           console.log("Using standard audio constraints.");
        } catch (e2) {
           console.warn("Standard constraints failed, falling back to minimal.", e2);
           // Attempt 3: Absolute fallback
           stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        }
      }

      const source = audioCtx.createMediaStreamSource(stream);
      source.connect(analyser);

      audioContextRef.current = audioCtx;
      analyserRef.current = analyser;
      mediaStreamRef.current = stream;

      setPermissionStatus('granted');
      setTunerState(prev => ({ ...prev, isListening: true }));
      updatePitch();
    } catch (err: any) {
      console.error("Error accessing microphone:", err);
      setPermissionStatus('denied');
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        setError("Access denied. Please check your phone settings to allow microphone access for this site.");
      } else if (err.name === 'NotFoundError') {
        setError("No microphone found. Please check your device.");
      } else {
        setError(`Unable to access microphone: ${err.message || 'Unknown error'}`);
      }
    }
  };

  const stopAudio = () => {
    if (requestRef.current) cancelAnimationFrame(requestRef.current);
    
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach(track => {
        track.stop();
        track.enabled = false;
      });
      mediaStreamRef.current = null;
    }

    if (audioContextRef.current) {
      audioContextRef.current.suspend(); 
      audioContextRef.current.close();
      audioContextRef.current = null;
    }
    
    setTunerState({
      isListening: false,
      detectedFreq: 0,
      detectedNote: null,
      targetNote: null,
      rms: 0,
    });
  };

  const updatePitch = useCallback(() => {
    if (!analyserRef.current || !audioContextRef.current) return;

    const analyser = analyserRef.current;
    const buffer = new Float32Array(analyser.fftSize);
    analyser.getFloatTimeDomainData(buffer);

    // 1. Detect Pitch
    const freq = autoCorrelate(buffer, audioContextRef.current.sampleRate);
    
    // 2. Process Pitch Data
    if (freq > -1) {
      const detectedNote = getNoteFromFrequency(freq);
      
      // 3. Auto-Tune Logic (Calculate Target)
      const targetNote = getTargetNote(
        detectedNote.midiNumber, 
        settings.scale, 
        settings.key
      );

      setTunerState(prev => ({
        ...prev,
        detectedFreq: freq,
        detectedNote,
        targetNote,
        rms: 0.5, // simplified for demo
      }));
    } else {
        // Decay detection when silence
        setTunerState(prev => ({ ...prev, detectedFreq: 0, detectedNote: null, targetNote: null }));
    }

    requestRef.current = requestAnimationFrame(updatePitch);
  }, [settings.scale, settings.key]);

  // Restart loop if settings change while running
  useEffect(() => {
    if (tunerState.isListening) {
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
      requestRef.current = requestAnimationFrame(updatePitch);
    }
  }, [updatePitch, tunerState.isListening]);

  return (
    <div className="min-h-screen bg-slate-900 flex flex-col items-center p-4 md:p-8 touch-manipulation">
      
      {/* Header */}
      <header className="w-full max-w-2xl flex justify-between items-center mb-6 md:mb-8 border-b border-slate-700 pb-4">
        <div className="flex items-center gap-2">
          <div className="w-3 h-3 bg-sky-500 rounded-full animate-pulse"></div>
          <h1 className="text-xl md:text-2xl font-bold tracking-tight text-white">VocalTune <span className="text-sky-500 font-mono">Mobile</span></h1>
        </div>
        <div className="text-[10px] md:text-xs text-slate-500 font-mono border border-slate-700 px-2 py-1 rounded">
          BETA v0.3
        </div>
      </header>

      {/* Main Rack */}
      <main className="w-full max-w-2xl bg-slate-800/50 backdrop-blur-sm rounded-2xl border border-slate-700 shadow-2xl overflow-hidden p-4 md:p-8">
        
        {/* Error Message */}
        {error && (
          <div className="mb-6 p-4 bg-red-500/10 border border-red-500/20 rounded-lg flex items-start gap-3 text-red-400 animate-fade-in">
            <AlertCircle size={20} className="mt-0.5 shrink-0" />
            <p className="text-sm font-medium">{error}</p>
          </div>
        )}

        {/* Top Controls */}
        <div className="flex flex-col md:flex-row gap-4 justify-between mb-8">
          <div className="w-full md:w-auto">
             {!tunerState.isListening ? (
                <button 
                  onClick={startAudio}
                  className="w-full md:w-auto flex justify-center items-center gap-2 bg-sky-600 hover:bg-sky-500 text-white px-6 py-3 md:py-2 rounded-lg font-semibold transition-all active:scale-95 shadow-lg shadow-sky-900/50 touch-manipulation"
                >
                  <Mic size={18} /> Tap to Start
                </button>
             ) : (
               <button 
                  onClick={stopAudio}
                  className="w-full md:w-auto flex justify-center items-center gap-2 bg-red-600 hover:bg-red-500 text-white px-6 py-3 md:py-2 rounded-lg font-semibold transition-all active:scale-95 touch-manipulation"
                >
                  <Square size={18} fill="currentColor" /> Stop
                </button>
             )}
          </div>

          {/* Scale Selectors */}
          <div className="grid grid-cols-2 gap-2 w-full md:w-auto">
            <select 
              className="bg-slate-900 text-slate-200 border border-slate-600 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-sky-500 w-full"
              value={settings.key}
              onChange={(e) => setSettings(p => ({...p, key: e.target.value as KeySignature}))}
            >
              {Object.values(KeySignature).map(k => <option key={k} value={k}>{k}</option>)}
            </select>
            <select 
              className="bg-slate-900 text-slate-200 border border-slate-600 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-sky-500 w-full"
              value={settings.scale}
              onChange={(e) => setSettings(p => ({...p, scale: e.target.value as ScaleType}))}
            >
              {Object.values(ScaleType).map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
        </div>

        {/* Visualizer Area */}
        <div className="mb-10 relative">
          <Visualizer analyser={analyserRef.current} isListening={tunerState.isListening} />
          
          {/* Overlay Stats */}
          <div className="absolute top-2 right-2 font-mono text-xs text-sky-400 bg-slate-900/50 px-2 rounded">
             {tunerState.detectedFreq > 0 ? `${tunerState.detectedFreq.toFixed(1)} Hz` : 'No Signal'}
          </div>
        </div>

        {/* Tuner Gauge */}
        <div className="flex flex-col items-center pb-12">
           <Gauge 
              note={tunerState.detectedNote} 
              targetNote={tunerState.targetNote}
              correctionEnabled={settings.correctionEnabled}
           />
        </div>

        {/* Parameters (Simulated) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-8 pt-6 border-t border-slate-700">
           <div className="flex flex-col gap-2">
              <div className="flex justify-between">
                <label className="text-sm font-semibold text-slate-400">Correction Amount</label>
                <span className="text-xs font-mono text-sky-400">{settings.correctionEnabled ? '100%' : '0%'}</span>
              </div>
              <button 
                onClick={() => setSettings(p => ({...p, correctionEnabled: !p.correctionEnabled}))}
                className={`w-full h-12 md:h-10 rounded-lg border transition-colors flex items-center justify-center font-bold text-xs tracking-widest uppercase ${settings.correctionEnabled ? 'bg-sky-500/20 border-sky-500 text-sky-400' : 'bg-slate-700 border-slate-600 text-slate-500'}`}
              >
                {settings.correctionEnabled ? 'Active' : 'Bypass'}
              </button>
           </div>
           
           <div className="flex flex-col gap-2 opacity-50 pointer-events-none" title="Processing Backend Required">
              <div className="flex justify-between">
                <label className="text-sm font-semibold text-slate-400">Retune Speed</label>
                <span className="text-xs font-mono text-slate-400">20ms</span>
              </div>
              <input type="range" className="w-full" disabled value={20} />
           </div>
        </div>
      </main>

      {/* Footer / Explanation */}
      <footer className="max-w-2xl mt-8 mb-8 text-center text-slate-500 text-sm px-4 w-full">
        <div className="flex flex-col items-center gap-4">
          <div className="flex items-center gap-2 p-3 bg-slate-800 rounded-lg border border-slate-700">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">Mic Permission:</span>
            {permissionStatus === 'granted' && (
              <span className="flex items-center gap-1 text-green-400 text-xs font-bold">
                <CheckCircle size={14} /> Granted
              </span>
            )}
            {permissionStatus === 'denied' && (
              <span className="flex items-center gap-1 text-red-400 text-xs font-bold">
                <XCircle size={14} /> Denied
              </span>
            )}
            {permissionStatus === 'unknown' && (
              <span className="text-slate-500 text-xs italic">Unknown</span>
            )}
            
            <button 
              onClick={checkPermissions}
              className="ml-4 px-3 py-1 bg-slate-700 hover:bg-slate-600 text-slate-300 text-xs rounded transition-colors"
            >
              Check Permission
            </button>
          </div>
          
          <p className="text-xs opacity-60 max-w-sm">
             Trouble connecting? Click "Check Permission" to test microphone access without starting audio processing.
          </p>
        </div>
      </footer>
    </div>
  );
};

export default App;