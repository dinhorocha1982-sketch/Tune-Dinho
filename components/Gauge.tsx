import React from 'react';
import { NoteData } from '../types';

interface GaugeProps {
  note: NoteData | null;
  targetNote: NoteData | null;
  correctionEnabled: boolean;
}

const Gauge: React.FC<GaugeProps> = ({ note, targetNote, correctionEnabled }) => {
  // Cents range from -50 to +50.
  // We map -50 to -45deg rotation, +50 to +45deg.
  const cents = note ? note.centsOff : 0;
  const rotation = (cents / 50) * 45; 
  
  const isPerfect = Math.abs(cents) < 5;
  const color = isPerfect ? 'text-green-400' : 'text-slate-200';
  const needleColor = isPerfect ? 'bg-green-500' : 'bg-red-500';

  return (
    <div className="relative w-64 h-32 mx-auto mb-8 flex flex-col items-center justify-end overflow-hidden">
      {/* Semi-circle background */}
      <div className="absolute top-0 w-64 h-64 rounded-full border-[12px] border-slate-700 border-b-0 box-border z-0 opacity-50"></div>
      
      {/* Markers */}
      <div className="absolute top-2 w-full h-full flex justify-center z-0">
        <div className="absolute w-1 h-4 bg-slate-500 top-0 transform -rotate-45 origin-bottom-center translate-y-[120px]" style={{ transformOrigin: '50% 120px' }}></div>
        <div className="absolute w-1 h-6 bg-green-500 top-0 transform translate-y-0"></div>
        <div className="absolute w-1 h-4 bg-slate-500 top-0 transform rotate-45 origin-bottom-center translate-y-[120px]" style={{ transformOrigin: '50% 120px' }}></div>
      </div>

      {/* Needle */}
      <div 
        className={`absolute bottom-0 w-1 h-28 ${needleColor} origin-bottom transition-transform duration-100 ease-linear z-10 rounded-full`}
        style={{ transform: `rotate(${rotation}deg)` }}
      ></div>

      {/* Pivot */}
      <div className="absolute bottom-[-8px] w-4 h-4 bg-slate-200 rounded-full z-20"></div>

      {/* Cents Display */}
      <div className="absolute bottom-8 font-mono text-xs text-slate-400">
        {note ? (cents > 0 ? `+${cents}` : cents) : '--'} cents
      </div>

      {/* Note Display Bubble */}
      <div className="absolute -bottom-16 flex flex-col items-center gap-2">
         {/* Input Note */}
        <div className={`text-6xl font-bold font-mono tracking-tighter ${color} drop-shadow-[0_0_15px_rgba(255,255,255,0.1)]`}>
          {note ? `${note.noteName}${note.octave}` : '--'}
        </div>
        
        {/* Correction Target */}
        {correctionEnabled && targetNote && note && targetNote.midiNumber !== note.midiNumber && (
            <div className="flex items-center gap-2 animate-pulse">
                <span className="text-xs text-slate-500 uppercase">Correcting to</span>
                <span className="text-xl font-bold text-sky-400 font-mono">
                    {targetNote.noteName}{targetNote.octave}
                </span>
            </div>
        )}
      </div>
    </div>
  );
};

export default Gauge;