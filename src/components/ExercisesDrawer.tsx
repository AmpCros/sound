import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  HelpCircle,
  X,
  Trophy,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Download,
  FileText,
  Play,
  RotateCcw,
  XCircle,
  AlertTriangle,
} from 'lucide-react';
import { ConsoleState } from '../types/console';
import { TRAINING_EXERCISES } from '../data/exercises';
import { FeedbackSessionStats } from './FeedbackTrainerBar';

interface ExercisesDrawerProps {
  state: ConsoleState;
  examModeActive: boolean;
  feedbackStats: FeedbackSessionStats;
  onExamModeChange: (active: boolean) => void;
  onResetConsoleForExam: () => void;
  onOpenFeedbackTrainer: () => void;
  onClose: () => void;
}

interface GradedCriterion {
  exerciseTitle: string;
  label: string;
  passed: boolean;
}

interface ExamSubmission {
  studentName: string;
  groupName: string;
  submittedAt: number;
  elapsedSec: number;
  scoreOver10: number;
  passedCount: number;
  totalCount: number;
  criteria: GradedCriterion[];
  ringOutSolved: boolean;
  ringOutPrecisionPct: number | null;
  state: ConsoleState;
}

function formatChrono(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function getGradeBadge(score: number): { label: string; colorClass: string } {
  if (score >= 9) return { label: 'Sobresaliente', colorClass: 'text-emerald-300 bg-emerald-500/20 border-emerald-500/40' };
  if (score >= 7) return { label: 'Notable', colorClass: 'text-sky-300 bg-sky-500/20 border-sky-500/40' };
  if (score >= 5) return { label: 'Aprobado', colorClass: 'text-amber-300 bg-amber-500/20 border-amber-500/40' };
  return { label: 'Necesita mejorar', colorClass: 'text-rose-300 bg-rose-500/20 border-rose-500/40' };
}

export const ExercisesDrawer: React.FC<ExercisesDrawerProps> = ({
  state,
  examModeActive,
  feedbackStats,
  onExamModeChange,
  onResetConsoleForExam,
  onOpenFeedbackTrainer,
  onClose,
}) => {
  const [tab, setTab] = useState<'practice' | 'exam'>(examModeActive ? 'exam' : 'practice');
  const [expandedId, setExpandedId] = useState<string>(TRAINING_EXERCISES[0].id);
  const [openHints, setOpenHints] = useState<Record<string, boolean>>({});

  // Exam State
  const [studentName, setStudentName] = useState('');
  const [groupName, setGroupName] = useState('');
  const [resetOnStart, setResetOnStart] = useState(true);
  const [includeRingOut, setIncludeRingOut] = useState(true);
  const [examPhase, setExamPhase] = useState<'setup' | 'running' | 'submitted'>(
    examModeActive ? 'running' : 'setup'
  );
  const [examStartMs, setExamStartMs] = useState<number | null>(null);
  const [examElapsedSec, setExamElapsedSec] = useState(0);
  const [examBaselineRingOuts, setExamBaselineRingOuts] = useState(0);
  const [submission, setSubmission] = useState<ExamSubmission | null>(null);

  useEffect(() => {
    if (examPhase !== 'running' || examStartMs === null) return;
    const id = window.setInterval(() => {
      setExamElapsedSec((performance.now() - examStartMs) / 1000);
    }, 500);
    return () => window.clearInterval(id);
  }, [examPhase, examStartMs]);

  const completedExercisesCount = TRAINING_EXERCISES.filter((ex) =>
    ex.steps.every((st) => st.check(state))
  ).length;

  const handleStartExam = () => {
    if (!studentName.trim()) return;
    if (resetOnStart) {
      onResetConsoleForExam();
    }
    setExamBaselineRingOuts(feedbackStats.roundsSolved);
    setExamStartMs(performance.now());
    setExamElapsedSec(0);
    setSubmission(null);
    setExamPhase('running');
    onExamModeChange(true);
  };

  const handleSubmitExam = () => {
    const criteria: GradedCriterion[] = [];
    for (const ex of TRAINING_EXERCISES) {
      for (const st of ex.steps) {
        criteria.push({
          exerciseTitle: ex.title,
          label: st.label,
          passed: st.check(state),
        });
      }
    }

    const ringOutSolved = feedbackStats.roundsSolved > examBaselineRingOuts;
    if (includeRingOut) {
      criteria.push({
        exerciseTitle: '7. Control de Acoples (Ring-Out)',
        label: 'Eliminar al menos 1 acople en un envío monitor AUX usando GEQ/PEQ',
        passed: ringOutSolved,
      });
    }

    const passedCount = criteria.filter((c) => c.passed).length;
    const totalCount = criteria.length;
    const scoreOver10 = Math.round((passedCount / Math.max(1, totalCount)) * 100) / 10;
    const elapsed = examStartMs ? (performance.now() - examStartMs) / 1000 : examElapsedSec;

    const result: ExamSubmission = {
      studentName: studentName.trim(),
      groupName: groupName.trim() || 'Sin grupo',
      submittedAt: Date.now(),
      elapsedSec: elapsed,
      scoreOver10,
      passedCount,
      totalCount,
      criteria,
      ringOutSolved,
      ringOutPrecisionPct: ringOutSolved ? feedbackStats.lastPrecisionPct : null,
      state: JSON.parse(JSON.stringify(state)) as ConsoleState,
    };

    setSubmission(result);
    setExamPhase('submitted');
    onExamModeChange(false);
  };

  const handleDownloadJson = () => {
    if (!submission) return;
    // Compatible with ScenesModal Import (.json) because top-level `state` is ConsoleState!
    const payload = {
      id: `exam-${submission.submittedAt}`,
      name: `Examen - ${submission.studentName} (${submission.scoreOver10.toFixed(1)}/10)`,
      description: `Grupo: ${submission.groupName} · Tiempo: ${formatChrono(submission.elapsedSec)} · ${submission.passedCount}/${submission.totalCount} criterios`,
      timestamp: submission.submittedAt,
      examReport: {
        studentName: submission.studentName,
        groupName: submission.groupName,
        elapsedSec: Math.round(submission.elapsedSec),
        scoreOver10: submission.scoreOver10,
        passedCount: submission.passedCount,
        totalCount: submission.totalCount,
        ringOutSolved: submission.ringOutSolved,
        ringOutPrecisionPct: submission.ringOutPrecisionPct,
        criteria: submission.criteria,
      },
      state: submission.state,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const safeName = submission.studentName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    a.download = `examen-sounddesk-${safeName}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadHtmlReport = () => {
    if (!submission) return;
    const dateStr = new Date(submission.submittedAt).toLocaleString('es-ES');
    const rows = submission.criteria
      .map(
        (c) => `
        <tr>
          <td style="padding:8px;border-bottom:1px solid #e2e8f0;">${c.exerciseTitle}</td>
          <td style="padding:8px;border-bottom:1px solid #e2e8f0;">${c.label}</td>
          <td style="padding:8px;border-bottom:1px solid #e2e8f0;font-weight:bold;color:${c.passed ? '#15803d' : '#b91c1c'};">
            ${c.passed ? '✓ SUPERADO' : '✗ PENDIENTE'}
          </td>
        </tr>`
      )
      .join('');

    const html = `<!doctype html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <title>Acta de Examen — SoundDesk Lab — ${submission.studentName}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #0f172a; max-width: 840px; margin: 32px auto; padding: 0 20px; }
    .header { display:flex; justify-content:space-between; align-items:center; border-bottom: 2px solid #0f172a; padding-bottom: 12px; margin-bottom: 20px; }
    .score { font-size: 32px; font-weight: 800; color: ${submission.scoreOver10 >= 5 ? '#15803d' : '#b91c1c'}; }
    .meta { display:grid; grid-template-columns: repeat(3, 1fr); gap: 12px; background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 8px; padding: 12px; margin-bottom: 20px; font-size: 13px; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th { text-align:left; background:#f1f5f9; padding:8px; border-bottom:2px solid #cbd5e1; }
    @media print { .no-print { display: none; } }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <h1 style="margin:0;font-size:20px;">SoundDesk Lab — Acta de Evaluación Práctica</h1>
      <div style="font-size:12px;color:#475569;margin-top:4px;">Simulador de Mesa Digital de Sonido en Directo</div>
    </div>
    <div class="score">${submission.scoreOver10.toFixed(1)} / 10</div>
  </div>
  <div class="meta">
    <div><strong>Alumno/a:</strong><br/>${submission.studentName}</div>
    <div><strong>Grupo:</strong><br/>${submission.groupName}</div>
    <div><strong>Fecha y duración:</strong><br/>${dateStr} (${formatChrono(submission.elapsedSec)})</div>
  </div>
  <p style="font-size:13px;"><strong>Criterios superados:</strong> ${submission.passedCount} de ${submission.totalCount}${
      submission.ringOutPrecisionPct !== null
        ? ` · <strong>Precisión Ring-Out:</strong> ${submission.ringOutPrecisionPct}%`
        : ''
    }</p>
  <table>
    <thead>
      <tr><th>Bloque</th><th>Criterio técnico evaluado</th><th>Resultado</th></tr>
    </thead>
    <tbody>${rows}</tbody>
  </table>
  <p class="no-print" style="margin-top:24px;">
    <button onclick="window.print()" style="padding:8px 16px;font-weight:bold;cursor:pointer;">Imprimir / Guardar como PDF</button>
  </p>
</body>
</html>`;

    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const safeName = submission.studentName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    a.download = `acta-sounddesk-${safeName}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <aside className="w-[340px] shrink-0 bg-[#10141c] border-l border-zinc-800 flex flex-col h-full overflow-hidden">
      {/* Header + Mode Switcher */}
      <div className="px-3 py-2 bg-[#151a24] border-b border-zinc-800 flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1 bg-[#0b0e14] p-0.5 rounded-md border border-zinc-800">
            <button
              disabled={examPhase === 'running'}
              onClick={() => setTab('practice')}
              className={`flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-40 ${
                tab === 'practice'
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Trophy className="w-3.5 h-3.5" /> Práctica
            </button>
            <button
              onClick={() => setTab('exam')}
              className={`flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-bold transition-colors cursor-pointer ${
                tab === 'exam'
                  ? 'bg-rose-500/25 text-rose-200'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <ClipboardCheck className="w-3.5 h-3.5" /> Modo Examen
            </button>
          </div>

          <button
            onClick={onClose}
            className="p-1 rounded hover:bg-zinc-800 text-zinc-400 hover:text-zinc-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {tab === 'practice' && (
          <div>
            <div className="flex items-center justify-between text-[10px] text-zinc-400 mb-1">
              <span>Verificación automática en tiempo real</span>
              <span className="font-mono text-emerald-300">
                {completedExercisesCount}/{TRAINING_EXERCISES.length}
              </span>
            </div>
            <div className="w-full h-1.5 bg-zinc-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-emerald-500 to-cyan-400 transition-all duration-300"
                style={{ width: `${(completedExercisesCount / TRAINING_EXERCISES.length) * 100}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* ==================== TAB 1: GUIDED PRACTICE ==================== */}
      {tab === 'practice' ? (
        <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
          {TRAINING_EXERCISES.map((ex) => {
            const doneCount = ex.steps.filter((st) => st.check(state)).length;
            const allDone = doneCount === ex.steps.length;
            const isOpen = expandedId === ex.id;

            return (
              <div
                key={ex.id}
                className={`rounded-lg border transition-colors ${
                  allDone
                    ? 'bg-emerald-950/25 border-emerald-500/40'
                    : 'bg-[#141923] border-zinc-800'
                }`}
              >
                <button
                  onClick={() => setExpandedId(isOpen ? '' : ex.id)}
                  className="w-full px-2.5 py-2 flex items-start justify-between gap-2 text-left cursor-pointer"
                >
                  <div className="flex items-start gap-2 min-w-0">
                    {allDone ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    ) : isOpen ? (
                      <ChevronDown className="w-4 h-4 text-zinc-400 shrink-0 mt-0.5" />
                    ) : (
                      <ChevronRight className="w-4 h-4 text-zinc-500 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0">
                      <div className="text-[11px] font-bold text-zinc-100 leading-snug">{ex.title}</div>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <span
                          className={`text-[9px] px-1.5 py-0.2 rounded font-semibold ${
                            ex.level === 'Básico'
                              ? 'bg-sky-500/15 text-sky-300'
                              : ex.level === 'Intermedio'
                              ? 'bg-amber-500/15 text-amber-300'
                              : 'bg-purple-500/15 text-purple-300'
                          }`}
                        >
                          {ex.level}
                        </span>
                        <span className="text-[10px] font-mono text-zinc-400">
                          {doneCount}/{ex.steps.length}
                        </span>
                      </div>
                    </div>
                  </div>
                </button>

                {isOpen && (
                  <div className="px-2.5 pb-2.5 pt-1 border-t border-zinc-800/70 space-y-2">
                    <p className="text-[11px] text-zinc-400 leading-relaxed">{ex.summary}</p>
                    <div className="space-y-1.5">
                      {ex.steps.map((step) => {
                        const passed = step.check(state);
                        const showHint = openHints[step.id];
                        return (
                          <div
                            key={step.id}
                            className={`rounded p-2 border text-[11px] ${
                              passed
                                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                                : 'bg-[#0c0f15] border-zinc-800 text-zinc-300'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-1.5">
                              <div className="flex items-start gap-1.5">
                                {passed ? (
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                                ) : (
                                  <Circle className="w-3.5 h-3.5 text-zinc-600 shrink-0 mt-0.5" />
                                )}
                                <span className="leading-snug">{step.label}</span>
                              </div>
                              <button
                                onClick={() =>
                                  setOpenHints((prev) => ({ ...prev, [step.id]: !prev[step.id] }))
                                }
                                className="text-zinc-500 hover:text-amber-300 shrink-0 cursor-pointer"
                                title="Mostrar pista"
                              >
                                <HelpCircle className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            {showHint && (
                              <p className="mt-1.5 pl-5 text-[10px] text-amber-300/90 leading-relaxed">
                                💡 {step.hint}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        /* ==================== TAB 2: EXAM MODE ==================== */
        <div className="flex-1 overflow-y-auto p-3 flex flex-col gap-3">
          {examPhase === 'setup' && (
            <div className="space-y-3">
              <div className="rounded-lg bg-rose-500/10 border border-rose-500/30 p-3">
                <div className="text-xs font-bold text-rose-200 flex items-center gap-1.5">
                  <ClipboardCheck className="w-4 h-4" /> Evaluación Práctica de Directo
                </div>
                <p className="text-[11px] text-zinc-300 mt-1 leading-relaxed">
                  En <strong>Modo Examen</strong> se ocultan las pistas y las marcas de verificación en tiempo real. Al entregar, se calcula la nota sobre 10 y se genera un acta imprimible + archivo de escena <code>.json</code> para el profesor.
                </p>
              </div>

              <div className="space-y-2">
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-400 mb-1">
                    Nombre y Apellidos del Alumno *
                  </label>
                  <input
                    value={studentName}
                    onChange={(e) => setStudentName(e.target.value)}
                    placeholder="Ej. Laura Martínez"
                    className="w-full bg-[#0b0e14] border border-zinc-700 rounded px-2.5 py-1.5 text-xs text-zinc-100 outline-none focus:border-rose-400"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-400 mb-1">
                    Grupo / Curso (opcional)
                  </label>
                  <input
                    value={groupName}
                    onChange={(e) => setGroupName(e.target.value)}
                    placeholder="Ej. 2º Sonido para Audiovisuales"
                    className="w-full bg-[#0b0e14] border border-zinc-700 rounded px-2.5 py-1.5 text-xs text-zinc-100 outline-none focus:border-rose-400"
                  />
                </div>
              </div>

              <div className="space-y-2 bg-[#141923] border border-zinc-800 rounded-lg p-2.5 text-[11px] text-zinc-300">
                <label className="flex items-start gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={resetOnStart}
                    onChange={(e) => setResetOnStart(e.target.checked)}
                    className="mt-0.5 accent-rose-500"
                  />
                  <span>Reiniciar la mesa a mezcla plana al empezar el examen</span>
                </label>
                <label className="flex items-start gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeRingOut}
                    onChange={(e) => setIncludeRingOut(e.target.checked)}
                    className="mt-0.5 accent-rose-500"
                  />
                  <span>Incluir prueba de Ring-Out (eliminar 1 acople en monitor AUX)</span>
                </label>
              </div>

              <button
                onClick={handleStartExam}
                disabled={!studentName.trim()}
                className="w-full flex items-center justify-center gap-1.5 py-2 rounded-lg bg-rose-500 hover:bg-rose-400 disabled:bg-zinc-800 disabled:text-zinc-500 text-white text-xs font-bold shadow cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" /> Comenzar Examen
              </button>
            </div>
          )}

          {examPhase === 'running' && (
            <div className="flex flex-col gap-2.5 flex-1">
              <div className="rounded-lg bg-rose-500/15 border border-rose-500/40 p-2.5 flex items-center justify-between">
                <div className="min-w-0">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-rose-300">
                    Examen en curso (sin pistas)
                  </div>
                  <div className="text-xs font-bold text-white truncate">{studentName}</div>
                </div>
                <div className="flex items-center gap-1 px-2 py-1 rounded bg-zinc-950/80 border border-rose-500/40 font-mono text-xs font-bold text-rose-200 tabular-nums shrink-0">
                  <Clock className="w-3.5 h-3.5 text-rose-400" />
                  {formatChrono(examElapsedSec)}
                </div>
              </div>

              {/* Tasks list WITHOUT live pass/fail hints */}
              <div className="space-y-2 flex-1">
                {TRAINING_EXERCISES.map((ex) => (
                  <div
                    key={ex.id}
                    className="rounded-lg bg-[#141923] border border-zinc-800 p-2.5 space-y-1"
                  >
                    <div className="text-[11px] font-bold text-zinc-100">{ex.title}</div>
                    <ul className="space-y-1 pl-1">
                      {ex.steps.map((st) => (
                        <li key={st.id} className="text-[10.5px] text-zinc-400 flex items-start gap-1.5">
                          <span className="text-zinc-600 mt-0.5">•</span>
                          <span>{st.label}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}

                {includeRingOut && (
                  <div className="rounded-lg bg-[#1e1316] border border-rose-500/35 p-2.5 space-y-1.5">
                    <div className="text-[11px] font-bold text-rose-200 flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 text-rose-400" />
                      7. Prueba de Ring-Out (Acoples)
                    </div>
                    <p className="text-[10.5px] text-zinc-300">
                      Lanza el simulador de acoples en un monitor AUX y neutraliza al menos 1 acople con el GEQ/PEQ.
                    </p>
                    <button
                      onClick={onOpenFeedbackTrainer}
                      className="w-full py-1.5 rounded bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-rose-200 text-[11px] font-bold cursor-pointer"
                    >
                      Abrir Simulador de Acoples
                    </button>
                  </div>
                )}
              </div>

              <button
                onClick={handleSubmitExam}
                className="w-full py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-extrabold shadow cursor-pointer sticky bottom-0"
              >
                Finalizar y Entregar Examen
              </button>
            </div>
          )}

          {examPhase === 'submitted' && submission && (
            <div className="space-y-3">
              {/* Final Grade Card */}
              <div className="rounded-xl bg-[#141923] border border-zinc-700 p-3.5 text-center space-y-1.5">
                <div className="text-[10px] uppercase tracking-wider font-bold text-zinc-400">
                  Calificación Final — {submission.studentName}
                </div>
                <div className="text-3xl font-extrabold font-mono text-white">
                  {submission.scoreOver10.toFixed(1)}{' '}
                  <span className="text-base text-zinc-500">/ 10</span>
                </div>
                <div className="flex items-center justify-center gap-2">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                      getGradeBadge(submission.scoreOver10).colorClass
                    }`}
                  >
                    {getGradeBadge(submission.scoreOver10).label}
                  </span>
                  <span className="text-[11px] font-mono text-zinc-400">
                    {submission.passedCount}/{submission.totalCount} · ⏱ {formatChrono(submission.elapsedSec)}
                  </span>
                </div>
              </div>

              {/* Download Actions */}
              <div className="grid grid-cols-1 gap-1.5">
                <button
                  onClick={handleDownloadJson}
                  className="flex items-center justify-center gap-1.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-bold cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> Descargar Entrega + Escena (.json)
                </button>
                <button
                  onClick={handleDownloadHtmlReport}
                  className="flex items-center justify-center gap-1.5 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-100 border border-zinc-700 text-xs font-semibold cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5 text-sky-400" /> Descargar Acta Imprimible (.html / PDF)
                </button>
              </div>

              {/* Detailed Breakdown */}
              <div className="space-y-1.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                  Desglose de Criterios
                </div>
                {submission.criteria.map((c, idx) => (
                  <div
                    key={idx}
                    className={`p-2 rounded border text-[10.5px] flex items-start gap-1.5 ${
                      c.passed
                        ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                        : 'bg-rose-500/10 border-rose-500/30 text-rose-200'
                    }`}
                  >
                    {c.passed ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                    ) : (
                      <XCircle className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
                    )}
                    <div>
                      <div className="text-[9px] text-zinc-400 font-semibold">{c.exerciseTitle}</div>
                      <div>{c.label}</div>
                    </div>
                  </div>
                ))}
              </div>

              <button
                onClick={() => {
                  setExamPhase('setup');
                  setSubmission(null);
                }}
                className="w-full flex items-center justify-center gap-1.5 py-1.5 rounded bg-zinc-900 hover:bg-zinc-800 text-zinc-300 border border-zinc-800 text-[11px] font-semibold cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Nuevo Examen
              </button>
            </div>
          )}
        </div>
      )}
    </aside>
  );
};
