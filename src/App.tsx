import React, { useCallback, useEffect, useState } from 'react';
import { Sparkles, Upload } from 'lucide-react';
import {
  AuxBusState,
  ConsoleScene,
  ConsoleState,
  FxBusState,
  InputChannelState,
  SelectedTarget,
  SendsOnFadersTarget,
  SubgroupState,
} from './types/console';
import {
  createDemoStartState,
  createPolishedLiveMixState,
  createZeroConsoleState,
} from './audio/defaults';
import { consoleAudioEngine } from './audio/ConsoleAudioEngine';
import { generateDemoBandTracks } from './audio/demoBandGenerator';
import { ActiveWorkspaceView, TopTransportBar } from './components/TopTransportBar';
import { ChannelStripView } from './components/ChannelStripView';
import { FaderBank, FaderBankLayer } from './components/FaderBank';
import { SignalFlowView } from './components/SignalFlowView';
import { ExercisesDrawer } from './components/ExercisesDrawer';
import { ScenesModal } from './components/ScenesModal';
import { FeedbackSessionStats, FeedbackTrainerBar } from './components/FeedbackTrainerBar';

const SCENES_STORAGE_KEY = 'sounddesk_lab_scenes_v1';

function loadSavedScenes(): ConsoleScene[] {
  try {
    const raw = localStorage.getItem(SCENES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function App() {
  const [state, setState] = useState<ConsoleState>(() => createDemoStartState());
  const [selectedTarget, setSelectedTarget] = useState<SelectedTarget>({ kind: 'channel', index: 8 }); // Start focused on Lead Vocal or Kick
  const [sofTarget, setSofTarget] = useState<SendsOnFadersTarget>(null);
  const [activeLayer, setActiveLayer] = useState<FaderBankLayer>('ch1-16');
  const [activeView, setActiveView] = useState<ActiveWorkspaceView>('console');
  const [showExercises, setShowExercises] = useState(false);
  const [showFeedbackTrainer, setShowFeedbackTrainer] = useState(false);
  const [examModeActive, setExamModeActive] = useState(false);
  const [feedbackStats, setFeedbackStats] = useState<FeedbackSessionStats>({
    roundsSolved: 0,
    lastSolveTimeSec: null,
    lastPrecisionPct: null,
  });
  const [showScenes, setShowScenes] = useState(false);

  const [isPlaying, setIsPlaying] = useState(false);
  const [loopEnabled, setLoopEnabled] = useState(true);
  const [totalDuration, setTotalDuration] = useState(0);
  const [oscMode, setOscMode] = useState<'off' | 'sine1k' | 'pink'>('off');
  const [statusToast, setStatusToast] = useState<string | null>(null);
  const [savedScenes, setSavedScenes] = useState<ConsoleScene[]>(() => loadSavedScenes());

  const showToast = useCallback((msg: string) => {
    setStatusToast(msg);
  }, []);

  useEffect(() => {
    if (!statusToast) return;
    const t = window.setTimeout(() => setStatusToast(null), 3200);
    return () => window.clearTimeout(t);
  }, [statusToast]);

  // Keep Web Audio engine synchronized with React console state
  useEffect(() => {
    consoleAudioEngine.syncState(state);
  }, [state]);

  // Attach shared RTA analyser to whichever channel/bus is selected
  useEffect(() => {
    consoleAudioEngine.attachRtaTarget(selectedTarget);
  }, [selectedTarget]);

  // Background rAF poller for bus meters & RTA FFT bins
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      consoleAudioEngine.updateBusMetersAndRta();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  // State updater helpers
  const updateChannel = useCallback(
    (index: number, updater: (ch: InputChannelState) => InputChannelState) => {
      setState((prev) => {
        const channels = [...prev.channels];
        channels[index] = updater(channels[index]);
        return { ...prev, channels };
      });
    },
    []
  );

  const updateSubgroup = useCallback(
    (index: number, updater: (s: SubgroupState) => SubgroupState) => {
      setState((prev) => {
        const subgroups = [...prev.subgroups];
        subgroups[index] = updater(subgroups[index]);
        return { ...prev, subgroups };
      });
    },
    []
  );

  const updateAux = useCallback(
    (index: number, updater: (a: AuxBusState) => AuxBusState) => {
      setState((prev) => {
        const auxes = [...prev.auxes];
        auxes[index] = updater(auxes[index]);
        return { ...prev, auxes };
      });
    },
    []
  );

  const updateFx = useCallback(
    (index: number, updater: (f: FxBusState) => FxBusState) => {
      setState((prev) => {
        const fxBuses = [...prev.fxBuses] as [FxBusState, FxBusState];
        fxBuses[index] = updater(fxBuses[index]);
        return { ...prev, fxBuses };
      });
    },
    []
  );

  const updateMaster = useCallback(
    (updater: (m: ConsoleState['master']) => ConsoleState['master']) => {
      setState((prev) => ({ ...prev, master: updater(prev.master) }));
    },
    []
  );

  // Multitrack Audio Loading
  const handleLoadDemoBand = useCallback(async () => {
    try {
      await consoleAudioEngine.ensureInitialized(state);
      const ctx = consoleAudioEngine.getContext()!;
      const tracks = generateDemoBandTracks(ctx);

      tracks.forEach((tr) => {
        consoleAudioEngine.setChannelBuffer(tr.channelIndex, tr.buffer);
      });

      setState((prev) => {
        const channels = prev.channels.map((ch, idx) => {
          const found = tracks.find((t) => t.channelIndex === idx);
          if (found) {
            return {
              ...ch,
              name: found.name,
              trackName: found.trackName,
              hasAudio: true,
              duration: found.buffer.duration,
            };
          }
          return ch;
        });
        return { ...prev, channels };
      });

      setTotalDuration(consoleAudioEngine.getTotalDuration());
      await consoleAudioEngine.play();
      setIsPlaying(true);
      showToast('Banda Demo de 10 pistas cargada y reproduciendo en bucle (112 BPM)');
    } catch (err) {
      console.error(err);
      showToast('Error al inicializar el motor de audio.');
    }
  }, [state, showToast]);

  const handleUploadFileToChannel = useCallback(
    async (channelIndex: number, file: File) => {
      try {
        await consoleAudioEngine.ensureInitialized(state);
        const { duration, name } = await consoleAudioEngine.loadAudioFile(channelIndex, file);
        const cleanLabel = name.replace(/\.[^/.]+$/, '').slice(0, 14);
        updateChannel(channelIndex, (c) => ({
          ...c,
          name: cleanLabel || c.name,
          trackName: name,
          hasAudio: true,
          duration,
        }));
        setTotalDuration(consoleAudioEngine.getTotalDuration());
        showToast(`Pista "${name}" cargada en CH ${String(channelIndex + 1).padStart(2, '0')}`);
      } catch (err) {
        console.error(err);
        showToast(`No se pudo decodificar el archivo "${file.name}"`);
      }
    },
    [state, updateChannel, showToast]
  );

  const handleBulkUploadStems = useCallback(
    async (files: FileList) => {
      await consoleAudioEngine.ensureInitialized(state);
      const sorted = Array.from(files).sort((a, b) => a.name.localeCompare(b.name));
      let loaded = 0;
      for (let i = 0; i < Math.min(16, sorted.length); i++) {
        try {
          const f = sorted[i];
          const { duration, name } = await consoleAudioEngine.loadAudioFile(i, f);
          const cleanLabel = name.replace(/\.[^/.]+$/, '').slice(0, 14);
          updateChannel(i, (c) => ({
            ...c,
            name: cleanLabel || c.name,
            trackName: name,
            hasAudio: true,
            duration,
          }));
          loaded++;
        } catch (err) {
          console.error('Error decoding file', sorted[i].name, err);
        }
      }
      setTotalDuration(consoleAudioEngine.getTotalDuration());
      showToast(`${loaded} pistas cargadas en canales CH 01–${String(loaded).padStart(2, '0')}`);
    },
    [state, updateChannel, showToast]
  );

  const handleClearAllTracks = useCallback(() => {
    consoleAudioEngine.clearAllBuffers();
    setIsPlaying(false);
    setTotalDuration(0);
    setState((prev) => ({
      ...prev,
      channels: prev.channels.map((c) => ({
        ...c,
        trackName: null,
        hasAudio: false,
        duration: 0,
      })),
    }));
    showToast('Todas las pistas de audio han sido eliminadas');
  }, [showToast]);

  // Transport controls
  const handlePlayPause = useCallback(async () => {
    if (totalDuration <= 0) {
      await handleLoadDemoBand();
      return;
    }
    if (isPlaying) {
      consoleAudioEngine.pause();
      setIsPlaying(false);
    } else {
      await consoleAudioEngine.play(state);
      setIsPlaying(true);
    }
  }, [isPlaying, totalDuration, state, handleLoadDemoBand]);

  const handleStop = useCallback(() => {
    consoleAudioEngine.stop();
    setIsPlaying(false);
  }, []);

  const handleToggleLoop = useCallback(() => {
    setLoopEnabled((prev) => {
      const next = !prev;
      consoleAudioEngine.setLoop(next);
      return next;
    });
  }, []);

  const handleSeek = useCallback((sec: number) => {
    consoleAudioEngine.seek(sec);
  }, []);

  const handleClearAllSolos = useCallback(() => {
    setState((prev) => ({
      ...prev,
      channels: prev.channels.map((c) => (c.solo ? { ...c, solo: false } : c)),
      subgroups: prev.subgroups.map((s) => (s.solo ? { ...s, solo: false } : s)),
      auxes: prev.auxes.map((a) => (a.solo ? { ...a, solo: false } : a)),
      fxBuses: prev.fxBuses.map((f) => (f.solo ? { ...f, solo: false } : f)) as [FxBusState, FxBusState],
    }));
  }, []);

  const handleCycleOsc = useCallback(async () => {
    const next: 'off' | 'sine1k' | 'pink' =
      oscMode === 'off' ? 'sine1k' : oscMode === 'sine1k' ? 'pink' : 'off';
    await consoleAudioEngine.setOscMode(next, state);
    setOscMode(next);
    if (next === 'sine1k') showToast('Oscilador 1 kHz activo en MAIN LR (-16 dBFS)');
    else if (next === 'pink') showToast('Generador de Ruido Rosa activo en MAIN LR (ideal para RTA)');
    else showToast('Generador OSC desactivado');
  }, [oscMode, state, showToast]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.code === 'Space') {
        e.preventDefault();
        void handlePlayPause();
      } else if (e.code === 'Escape') {
        setSofTarget(null);
        setShowScenes(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handlePlayPause]);

  // Scenes & Presets (preserve loaded audio track metadata when recalling scenes!)
  const mergeScenePreservingAudio = useCallback((targetState: ConsoleState): ConsoleState => {
    return {
      ...targetState,
      channels: targetState.channels.map((ch, idx) => ({
        ...ch,
        hasAudio: state.channels[idx]?.hasAudio ?? false,
        trackName: state.channels[idx]?.trackName ?? null,
        duration: state.channels[idx]?.duration ?? 0,
      })),
    };
  }, [state.channels]);

  const handleSaveScene = (name: string, description: string) => {
    const scene: ConsoleScene = {
      id: `sc-${Date.now()}`,
      name,
      description,
      timestamp: Date.now(),
      state,
    };
    const next = [scene, ...savedScenes];
    setSavedScenes(next);
    localStorage.setItem(SCENES_STORAGE_KEY, JSON.stringify(next));
    showToast(`Escena "${name}" guardada`);
  };

  const handleDeleteScene = (id: string) => {
    const next = savedScenes.filter((s) => s.id !== id);
    setSavedScenes(next);
    localStorage.setItem(SCENES_STORAGE_KEY, JSON.stringify(next));
  };

  const handleRecallScene = (scState: ConsoleState) => {
    setState(mergeScenePreservingAudio(scState));
    showToast('Escena cargada en la consola');
  };

  const handleLoadPreset = (preset: 'zero' | 'demo-raw' | 'demo-polished') => {
    if (preset === 'zero') {
      setState(mergeScenePreservingAudio(createZeroConsoleState()));
      showToast('Consola reseteada a cero');
    } else if (preset === 'demo-raw') {
      setState(mergeScenePreservingAudio(createDemoStartState()));
      showToast('Escena inicial "Banda Demo Plana" cargada');
    } else {
      setState(mergeScenePreservingAudio(createPolishedLiveMixState()));
      showToast('Escena de referencia "Mezcla Directo Pro" cargada');
    }
  };

  const handlePrepareAuxForRingOut = useCallback(
    (auxIndex: number, resetEq: boolean) => {
      setSelectedTarget({ kind: 'aux', index: auxIndex });
      setActiveView('console');
      setState((prev) => ({
        ...prev,
        channels: prev.channels.map((c) => (c.solo ? { ...c, solo: false } : c)),
        subgroups: prev.subgroups.map((s) => (s.solo ? { ...s, solo: false } : s)),
        fxBuses: prev.fxBuses.map((f) => (f.solo ? { ...f, solo: false } : f)) as [FxBusState, FxBusState],
        auxes: prev.auxes.map((a, i) =>
          i === auxIndex
            ? {
                ...a,
                mute: false,
                solo: true, // AFL listen so student immediately hears the stage monitor wedge!
                geq: resetEq
                  ? { enabled: true, gains: new Array(15).fill(0) }
                  : { ...a.geq, enabled: true },
              }
            : { ...a, solo: false }
        ),
      }));
    },
    []
  );

  const hasAnyAudio = state.channels.some((c) => c.hasAudio);
  const anySoloActive =
    state.channels.some((c) => c.solo) ||
    state.subgroups.some((s) => s.solo) ||
    state.auxes.some((a) => a.solo) ||
    state.fxBuses.some((f) => f.solo);

  const selectedChannelIndex = selectedTarget.kind === 'channel' ? selectedTarget.index : 0;

  return (
    <div className="h-screen w-screen flex flex-col bg-[#0b0d11] text-zinc-100 overflow-hidden">
      {/* Top Transport & Mode Bar */}
      <TopTransportBar
        isPlaying={isPlaying}
        loopEnabled={loopEnabled}
        totalDuration={totalDuration}
        hasAnyAudio={hasAnyAudio}
        anySoloActive={anySoloActive}
        soloMode={state.master.soloMode}
        activeView={activeView}
        showExercises={showExercises}
        showFeedbackTrainer={showFeedbackTrainer}
        examModeActive={examModeActive}
        oscMode={oscMode}
        onPlayPause={() => void handlePlayPause()}
        onStop={handleStop}
        onToggleLoop={handleToggleLoop}
        onSeek={handleSeek}
        onLoadDemoBand={() => void handleLoadDemoBand()}
        onBulkUploadStems={(files) => void handleBulkUploadStems(files)}
        onClearAllTracks={handleClearAllTracks}
        onChangeView={setActiveView}
        onToggleExercises={() => setShowExercises((v) => !v)}
        onToggleFeedbackTrainer={() => setShowFeedbackTrainer((v) => !v)}
        onOpenScenes={() => setShowScenes(true)}
        onClearAllSolos={handleClearAllSolos}
        onCycleOsc={() => void handleCycleOsc()}
      />

      {/* Stage Monitor Feedback / Ring-Out Trainer Bar */}
      {showFeedbackTrainer && (
        <FeedbackTrainerBar
          state={state}
          examModeActive={examModeActive}
          onPrepareAuxForRingOut={handlePrepareAuxForRingOut}
          onFeedbackSolved={(nextStats) => {
            setFeedbackStats(nextStats);
            showToast(
              `¡Acople eliminado en ${nextStats.lastSolveTimeSec?.toFixed(1)}s! Precisión: ${nextStats.lastPrecisionPct}%`
            );
          }}
          onClose={() => setShowFeedbackTrainer(false)}
        />
      )}

      {/* Quick Onboarding Ribbon when no audio is loaded yet */}
      {!hasAnyAudio && (
        <div className="px-4 py-2 bg-gradient-to-r from-amber-500/15 via-sky-500/10 to-purple-500/15 border-b border-amber-500/30 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="text-xs text-zinc-200 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
            <span>
              <strong>Bienvenido a SoundDesk Lab:</strong> carga tus propias pistas multitrack arrastrando archivos WAV/MP3 sobre cualquier canal o inicia inmediatamente con la <strong>Banda Demo de 10 pistas</strong>.
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => void handleLoadDemoBand()}
              className="flex items-center gap-1.5 px-3 py-1 rounded-md bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-bold shadow cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" /> Cargar Banda Demo y Reproducir
            </button>
            <label className="flex items-center gap-1.5 px-3 py-1 rounded-md bg-zinc-800 hover:bg-zinc-700 text-zinc-100 text-xs font-semibold border border-zinc-700 cursor-pointer">
              <Upload className="w-3.5 h-3.5" /> Subir Stems Propios
              <input
                type="file"
                accept="audio/*"
                multiple
                className="hidden"
                onChange={(e) => {
                  if (e.target.files && e.target.files.length > 0) {
                    void handleBulkUploadStems(e.target.files);
                    e.target.value = '';
                  }
                }}
              />
            </label>
          </div>
        </div>
      )}

      {/* Main Content Area + Optional Exercises Drawer */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        <main className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
          {/* Upper Console Screen: Channel Strip OR Live Signal Flow Inspector */}
          {activeView === 'console' ? (
            <ChannelStripView
              state={state}
              selectedTarget={selectedTarget}
              onUpdateChannel={updateChannel}
              onUpdateSubgroup={updateSubgroup}
              onUpdateAux={updateAux}
              onUpdateFx={updateFx}
              onUpdateMaster={updateMaster}
              onUploadFileToChannel={(idx, file) => void handleUploadFileToChannel(idx, file)}
              onSetSofTarget={(t) => {
                setSofTarget(t);
                if (t && activeLayer === 'buses') setActiveLayer('ch1-16');
              }}
            />
          ) : (
            <SignalFlowView
              state={state}
              selectedChannelIndex={selectedChannelIndex}
              onSelectChannelIndex={(idx) => setSelectedTarget({ kind: 'channel', index: idx })}
              onJumpToTarget={(target) => {
                setSelectedTarget(target);
                setActiveView('console');
                if (target.kind === 'subgroup' || target.kind === 'aux' || target.kind === 'fx') {
                  setActiveLayer('buses');
                }
              }}
            />
          )}

          {/* Lower Console Hardware Fader Surface */}
          <FaderBank
            state={state}
            selectedTarget={selectedTarget}
            sofTarget={sofTarget}
            activeLayer={activeLayer}
            onChangeLayer={setActiveLayer}
            onSelectTarget={setSelectedTarget}
            onSetSofTarget={setSofTarget}
            onUpdateChannel={updateChannel}
            onUpdateSubgroup={updateSubgroup}
            onUpdateAux={updateAux}
            onUpdateFx={updateFx}
            onUpdateMaster={updateMaster}
            onUploadFileToChannel={(idx, file) => void handleUploadFileToChannel(idx, file)}
          />
        </main>

        {/* Guided Live Sound Training & Exam Mode Drawer */}
        {showExercises && (
          <ExercisesDrawer
            state={state}
            examModeActive={examModeActive}
            feedbackStats={feedbackStats}
            onExamModeChange={setExamModeActive}
            onResetConsoleForExam={() => {
              consoleAudioEngine.stopFeedbackSimulation();
              handleLoadPreset('demo-raw');
            }}
            onOpenFeedbackTrainer={() => setShowFeedbackTrainer(true)}
            onClose={() => setShowExercises(false)}
          />
        )}
      </div>

      {/* Scenes & Presets Modal */}
      {showScenes && (
        <ScenesModal
          currentState={state}
          savedScenes={savedScenes}
          onClose={() => setShowScenes(false)}
          onSaveScene={handleSaveScene}
          onRecallScene={handleRecallScene}
          onDeleteScene={handleDeleteScene}
          onLoadPreset={handleLoadPreset}
        />
      )}

      {/* Subtle Top-Right Toast Notification (never overlaps fader scribble strips) */}
      {statusToast && (
        <div className="fixed top-14 right-4 z-50 px-3.5 py-2 rounded-lg bg-zinc-900/95 border border-amber-500/40 text-xs text-amber-100 shadow-2xl pointer-events-none">
          {statusToast}
        </div>
      )}
    </div>
  );
}

export default App;
