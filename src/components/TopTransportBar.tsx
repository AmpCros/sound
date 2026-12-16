import React, { useEffect, useRef, useState } from 'react';
import {
  Play,
  Pause,
  Square,
  Repeat,
  Upload,
  Sparkles,
  Sliders,
  GitBranch,
  GraduationCap,
  FolderOpen,
  Headphones,
  Trash2,
  Radio,
  AlertTriangle,
} from 'lucide-react';
import { consoleAudioEngine } from '../audio/ConsoleAudioEngine';

export type ActiveWorkspaceView = 'console' | 'signalflow';

interface TopTransportBarProps {
  isPlaying: boolean;
  loopEnabled: boolean;
  totalDuration: number;
  hasAnyAudio: boolean;
  anySoloActive: boolean;
  soloMode: 'PFL' | 'AFL';
  activeView: ActiveWorkspaceView;
  showExercises: boolean;
  showFeedbackTrainer: boolean;
  examModeActive: boolean;
  oscMode: 'off' | 'sine1k' | 'pink';
  onPlayPause: () => void;
  onStop: () => void;
  onToggleLoop: () => void;
  onSeek: (sec: number) => void;
  onLoadDemoBand: () => void;
  onBulkUploadStems: (files: FileList) => void;
  onClearAllTracks: () => void;
  onChangeView: (view: ActiveWorkspaceView) => void;
  onToggleExercises: () => void;
  onToggleFeedbackTrainer: () => void;
  onOpenScenes: () => void;
  onClearAllSolos: () => void;
  onCycleOsc: () => void;
}

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '00:00.0';
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  return `${String(mins).padStart(2, '0')}:${rem < 10 ? '0' : ''}${rem.toFixed(1)}`;
}

export const TopTransportBar: React.FC<TopTransportBarProps> = ({
  isPlaying,
  loopEnabled,
  totalDuration,
  hasAnyAudio,
  anySoloActive,
  soloMode,
  activeView,
  showExercises,
  showFeedbackTrainer,
  examModeActive,
  oscMode,
  onPlayPause,
  onStop,
  onToggleLoop,
  onSeek,
  onLoadDemoBand,
  onBulkUploadStems,
  onClearAllTracks,
  onChangeView,
  onToggleExercises,
  onToggleFeedbackTrainer,
  onOpenScenes,
  onClearAllSolos,
  onCycleOsc,
}) => {
  const [displayTime, setDisplayTime] = useState(0);
  const bulkInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let raf = 0;
    const update = () => {
      setDisplayTime(consoleAudioEngine.getCurrentTime());
      raf = requestAnimationFrame(update);
    };
    raf = requestAnimationFrame(update);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <header className="h-12 px-3 bg-[#101319] border-b border-zinc-800/90 flex items-center justify-between gap-2 shrink-0 select-none">
      {/* Brand */}
      <div className="flex items-center gap-2 min-w-0 shrink-0">
        <div className="w-7 h-7 rounded-md bg-gradient-to-br from-amber-500 to-orange-600 flex items-center justify-center shadow-[0_0_12px_rgba(245,158,11,0.35)] shrink-0">
          <Sliders className="w-4 h-4 text-zinc-950 stroke-[2.5]" />
        </div>
        <div className="leading-tight hidden md:block">
          <div className="text-xs font-bold tracking-wider text-zinc-100 flex items-center gap-1.5 whitespace-nowrap">
            SOUNDDESK <span className="text-amber-400">LAB</span>
            <span className="hidden xl:inline-block text-[9px] font-mono px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-400 border border-zinc-700">
              16CH DIGITAL
            </span>
          </div>
          <div className="hidden xl:block text-[10px] text-zinc-500 whitespace-nowrap">
            Simulador de Mesa Digital de Directo
          </div>
        </div>
      </div>

      {/* Multitrack Transport & Timeline */}
      <div className="flex items-center gap-2 bg-[#0a0c11] border border-zinc-800 rounded-lg px-2 py-1">
        <button
          onClick={onPlayPause}
          disabled={!hasAnyAudio}
          className={`p-1.5 rounded transition-colors ${
            !hasAnyAudio
              ? 'text-zinc-600 cursor-not-allowed'
              : isPlaying
              ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
              : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-100'
          }`}
          title="Reproducir / Pausar (Espacio)"
        >
          {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
        </button>

        <button
          onClick={onStop}
          disabled={!hasAnyAudio}
          className="p-1.5 rounded bg-zinc-800/80 hover:bg-zinc-700 text-zinc-300 disabled:text-zinc-600 disabled:cursor-not-allowed"
          title="Detener y volver al inicio"
        >
          <Square className="w-3.5 h-3.5" />
        </button>

        <button
          onClick={onToggleLoop}
          className={`p-1.5 rounded transition-colors ${
            loopEnabled
              ? 'bg-sky-500/20 text-sky-400 border border-sky-500/40'
              : 'bg-zinc-800/80 text-zinc-500 hover:text-zinc-300'
          }`}
          title="Bucle (Loop)"
        >
          <Repeat className="w-3.5 h-3.5" />
        </button>

        {/* Time & Scrub Bar */}
        <div className="flex items-center gap-2 px-1.5">
          <span className="text-[11px] font-mono tabular-nums text-amber-400 min-w-[50px]">
            {formatTime(displayTime)}
          </span>
          <input
            type="range"
            min={0}
            max={Math.max(0.1, totalDuration)}
            step={0.05}
            value={Math.min(displayTime, totalDuration)}
            disabled={!hasAnyAudio}
            onChange={(e) => onSeek(parseFloat(e.target.value))}
            className="w-24 md:w-36 accent-amber-500 h-1.5 bg-zinc-800 rounded-lg cursor-pointer"
          />
          <span className="text-[10px] font-mono tabular-nums text-zinc-500 min-w-[46px]">
            {formatTime(totalDuration)}
          </span>
        </div>

        <div className="h-4 w-[1px] bg-zinc-800" />

        {/* Demo Band & Bulk Stems Loader */}
        <button
          onClick={onLoadDemoBand}
          className="flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/35 transition-colors cursor-pointer"
          title="Cargar 10 pistas sincronizadas de Banda Demo (Batería con bleed, Bajo, Guitarras, Teclado, Voces)"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span className="hidden lg:inline">Banda Demo</span>
        </button>

        <input
          ref={bulkInputRef}
          type="file"
          accept="audio/*"
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files && e.target.files.length > 0) {
              onBulkUploadStems(e.target.files);
              e.target.value = '';
            }
          }}
        />
        <button
          onClick={() => bulkInputRef.current?.click()}
          className="flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-zinc-700 transition-colors cursor-pointer"
          title="Cargar múltiples archivos WAV/MP3/FLAC a canales consecutivos"
        >
          <Upload className="w-3.5 h-3.5" />
          <span className="hidden lg:inline">Cargar Pistas</span>
        </button>

        {hasAnyAudio && (
          <button
            onClick={onClearAllTracks}
            className="p-1.5 rounded bg-zinc-800/70 hover:bg-red-500/20 text-zinc-400 hover:text-red-400 transition-colors cursor-pointer"
            title="Vaciar todas las pistas cargadas"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Right Navigation & Solo Status */}
      <div className="flex items-center gap-1.5">
        {anySoloActive && (
          <button
            onClick={onClearAllSolos}
            className="flex items-center gap-1 px-2 py-1 rounded text-[10px] font-bold bg-yellow-400 text-zinc-950 animate-pulse cursor-pointer"
            title="Escuchando Bus SOLO en auriculares (Control Room). Clic para desactivar todos los SOLO."
          >
            <Headphones className="w-3.5 h-3.5" />
            SOLO {soloMode}
          </button>
        )}

        <button
          onClick={onCycleOsc}
          className={`flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-bold border transition-colors cursor-pointer ${
            oscMode !== 'off'
              ? 'bg-rose-500/25 text-rose-200 border-rose-500/50'
              : 'bg-zinc-900 hover:bg-zinc-800 text-zinc-400 border-zinc-800'
          }`}
          title="Generador de señal de prueba (Off → 1 kHz → Ruido Rosa) enviado al Master LR"
        >
          <Radio className="w-3.5 h-3.5" />
          <span>{oscMode === 'off' ? 'OSC' : oscMode === 'sine1k' ? '1kHz' : 'PINK'}</span>
        </button>

        <div className="flex bg-[#0a0c11] p-0.5 rounded-md border border-zinc-800">
          <button
            onClick={() => onChangeView('console')}
            className={`flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium transition-colors cursor-pointer ${
              activeView === 'console'
                ? 'bg-zinc-800 text-zinc-100'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Sliders className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">Consola</span>
          </button>
          <button
            onClick={() => onChangeView('signalflow')}
            className={`flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium transition-colors cursor-pointer ${
              activeView === 'signalflow'
                ? 'bg-sky-500/20 text-sky-300'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
            title="Inspector visual de flujo de señal en tiempo real"
          >
            <GitBranch className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">Flujo Señal</span>
          </button>
        </div>

        <button
          onClick={onToggleFeedbackTrainer}
          className={`flex items-center gap-1 px-2 py-1.5 rounded-md text-[11px] font-medium border transition-colors cursor-pointer ${
            showFeedbackTrainer
              ? 'bg-rose-500/25 text-rose-200 border-rose-500/50'
              : 'bg-zinc-900 hover:bg-zinc-800 text-rose-300/85 border-zinc-700'
          }`}
          title="Simulador de Acoples en monitores (Ring-Out Trainer)"
        >
          <AlertTriangle className="w-3.5 h-3.5" />
          <span className="hidden lg:inline">Acoples</span>
        </button>

        <button
          onClick={onToggleExercises}
          className={`flex items-center gap-1 px-2.5 py-1.5 rounded-md text-[11px] font-medium border transition-colors cursor-pointer ${
            examModeActive
              ? 'bg-rose-600 text-white border-rose-400 shadow-[0_0_10px_rgba(225,29,72,0.45)]'
              : showExercises
              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
              : 'bg-zinc-900 hover:bg-zinc-800 text-zinc-300 border-zinc-700'
          }`}
          title="Abrir modo Prácticas Guiadas y Modo Examen"
        >
          <GraduationCap className="w-3.5 h-3.5" />
          <span className="hidden md:inline">{examModeActive ? 'Examen' : 'Prácticas'}</span>
        </button>

        <button
          onClick={onOpenScenes}
          className="flex items-center gap-1 px-2.5 py-1.5 rounded-md text-[11px] font-medium bg-zinc-900 hover:bg-zinc-800 text-zinc-300 border border-zinc-700 transition-colors cursor-pointer"
          title="Escenas, Presets y Exportar/Importar JSON"
        >
          <FolderOpen className="w-3.5 h-3.5" />
          <span className="hidden md:inline">Escenas</span>
        </button>
      </div>
    </header>
  );
};
