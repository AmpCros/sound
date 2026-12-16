import React, { useRef, useState } from 'react';
import { X, Save, Download, Upload, Trash2, Sparkles, RotateCcw } from 'lucide-react';
import { ConsoleScene, ConsoleState } from '../types/console';

interface ScenesModalProps {
  currentState: ConsoleState;
  savedScenes: ConsoleScene[];
  onClose: () => void;
  onSaveScene: (name: string, description: string) => void;
  onRecallScene: (state: ConsoleState) => void;
  onDeleteScene: (id: string) => void;
  onLoadPreset: (preset: 'zero' | 'demo-raw' | 'demo-polished') => void;
}

export const ScenesModal: React.FC<ScenesModalProps> = ({
  currentState,
  savedScenes,
  onClose,
  onSaveScene,
  onRecallScene,
  onDeleteScene,
  onLoadPreset,
}) => {
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleExportJson = () => {
    const payload: ConsoleScene = {
      id: `export-${Date.now()}`,
      name: name.trim() || 'Escena SoundDesk Lab',
      description: desc.trim() || 'Exportada desde SoundDesk Lab',
      timestamp: Date.now(),
      state: currentState,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${payload.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const stateToLoad: ConsoleState | undefined = parsed?.state?.channels ? parsed.state : parsed?.channels ? parsed : undefined;
      if (!stateToLoad) {
        setImportError('El archivo JSON no tiene el formato de una escena SoundDesk Lab.');
        return;
      }
      setImportError(null);
      onRecallScene(stateToLoad);
      onClose();
    } catch {
      setImportError('No se pudo leer el archivo JSON.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-2xl bg-[#131720] border border-zinc-700 rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
        <div className="px-4 py-3 bg-[#181d29] border-b border-zinc-800 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-zinc-100">Gestor de Escenas & Snapshots</h2>
            <p className="text-[11px] text-zinc-400">
              Guarda mezclas, carga plantillas de clase o exporta/importa escenas en JSON para evaluar a los alumnos.
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded hover:bg-zinc-800 text-zinc-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4 overflow-y-auto">
          {/* Quick Presets */}
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 mb-2">
              Escenas de Fábrica / Formación
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                onClick={() => {
                  onLoadPreset('demo-raw');
                  onClose();
                }}
                className="p-2.5 rounded-lg bg-[#0d1118] hover:bg-zinc-800/80 border border-zinc-800 text-left cursor-pointer transition-colors"
              >
                <div className="text-xs font-bold text-sky-300">Banda Demo (Plana)</div>
                <div className="text-[10px] text-zinc-400 mt-0.5">
                  Balance básico sin EQ, sin Gate ni Compresión. Ideal para iniciar prácticas.
                </div>
              </button>

              <button
                onClick={() => {
                  onLoadPreset('demo-polished');
                  onClose();
                }}
                className="p-2.5 rounded-lg bg-[#0d1118] hover:bg-zinc-800/80 border border-amber-500/30 text-left cursor-pointer transition-colors"
              >
                <div className="text-xs font-bold text-amber-300 flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5" /> Mezcla Directo Pro
                </div>
                <div className="text-[10px] text-zinc-400 mt-0.5">
                  Referencia completa: Subgrupos, Gate en Caja, Comp, Monitor AUX 1 + GEQ y FX.
                </div>
              </button>

              <button
                onClick={() => {
                  onLoadPreset('zero');
                  onClose();
                }}
                className="p-2.5 rounded-lg bg-[#0d1118] hover:bg-red-950/30 border border-zinc-800 hover:border-red-500/40 text-left cursor-pointer transition-colors"
              >
                <div className="text-xs font-bold text-rose-300 flex items-center gap-1">
                  <RotateCcw className="w-3.5 h-3.5" /> Consola a Cero
                </div>
                <div className="text-[10px] text-zinc-400 mt-0.5">
                  Resetea todos los faders, envíos, EQs, dinámicas y ruteos a valores iniciales.
                </div>
              </button>
            </div>
          </div>

          {/* Save Current Scene + JSON Export/Import */}
          <div className="bg-[#0d1118] border border-zinc-800 rounded-lg p-3 space-y-2.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
              Guardar Escena Actual
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Nombre (ej. Prueba de sonido Grupo A)"
                className="flex-1 bg-zinc-900 border border-zinc-700 rounded px-2.5 py-1.5 text-xs text-zinc-100 outline-none focus:border-amber-400"
              />
              <input
                value={desc}
                onChange={(e) => setDesc(e.target.value)}
                placeholder="Notas opcionales"
                className="flex-1 bg-zinc-900 border border-zinc-700 rounded px-2.5 py-1.5 text-xs text-zinc-100 outline-none focus:border-amber-400"
              />
              <button
                onClick={() => {
                  if (!name.trim()) return;
                  onSaveScene(name.trim(), desc.trim());
                  setName('');
                  setDesc('');
                }}
                disabled={!name.trim()}
                className="flex items-center justify-center gap-1 px-3 py-1.5 rounded bg-amber-500 hover:bg-amber-400 disabled:bg-zinc-800 disabled:text-zinc-500 text-zinc-950 text-xs font-bold cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" /> Guardar
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-zinc-800/80">
              <button
                onClick={handleExportJson}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-[11px] text-zinc-200 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-sky-400" /> Exportar Escena (.json)
              </button>

              <input
                ref={fileRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) {
                    void handleImportJson(f);
                    e.target.value = '';
                  }
                }}
              />
              <button
                onClick={() => fileRef.current?.click()}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-[11px] text-zinc-200 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 text-emerald-400" /> Importar Escena (.json)
              </button>

              {importError && <span className="text-[11px] text-red-400">{importError}</span>}
            </div>
          </div>

          {/* Saved Scenes List */}
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 mb-2">
              Escenas Guardadas en este Navegador ({savedScenes.length})
            </div>
            {savedScenes.length === 0 ? (
              <div className="text-xs text-zinc-500 bg-[#0d1118] border border-zinc-800/80 rounded-lg p-4 text-center">
                Aún no hay escenas guardadas. Crea una arriba para guardar el estado completo de la mesa.
              </div>
            ) : (
              <div className="space-y-1.5">
                {savedScenes.map((sc) => (
                  <div
                    key={sc.id}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#0d1118] border border-zinc-800"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-zinc-100 truncate">{sc.name}</div>
                      <div className="text-[10px] text-zinc-400 truncate">
                        {sc.description || 'Sin descripción'} ·{' '}
                        {new Date(sc.timestamp).toLocaleString('es-ES', {
                          day: '2-digit',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        onClick={() => {
                          onRecallScene(sc.state);
                          onClose();
                        }}
                        className="px-2.5 py-1 rounded bg-sky-500/20 hover:bg-sky-500/30 text-sky-300 text-[11px] font-bold cursor-pointer"
                      >
                        Cargar
                      </button>
                      <button
                        onClick={() => onDeleteScene(sc.id)}
                        className="p-1.5 rounded bg-zinc-800 hover:bg-red-500/20 text-zinc-400 hover:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
