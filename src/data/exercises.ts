import { ConsoleState } from '../types/console';
import { faderPosToDb } from '../audio/dspMath';

export interface ExerciseStepCheck {
  id: string;
  label: string;
  hint: string;
  check: (state: ConsoleState) => boolean;
}

export interface TrainingExercise {
  id: string;
  title: string;
  level: 'Básico' | 'Intermedio' | 'Avanzado';
  category: string;
  summary: string;
  steps: ExerciseStepCheck[];
}

export const TRAINING_EXERCISES: TrainingExercise[] = [
  {
    id: 'ex-hpf-cleanup',
    title: '1. Limpieza de Graves con HPF y EQ',
    level: 'Básico',
    category: 'Preamp & EQ',
    summary:
      'En directo, los micrófonos captan graves indeseados del escenario (efecto proximidad y sangrado del bombo). Aplica HPF y limpia los medios-graves en Voz Lead y Hi-Hat.',
    steps: [
      {
        id: 'hpf-vox',
        label: 'Activa el HPF en CH 09 (Voz Lead) entre 90 Hz y 150 Hz',
        hint: 'Selecciona CH 09, enciende HPF en la sección Preamp y ajusta la frecuencia.',
        check: (s) => s.channels[8].hpfEnabled && s.channels[8].hpfFreq >= 90 && s.channels[8].hpfFreq <= 160,
      },
      {
        id: 'hpf-hh',
        label: 'Activa el HPF en CH 03 (Hi-Hat) por encima de 200 Hz',
        hint: 'El Hi-Hat no necesita subgraves; sube el HPF por encima de 200 Hz para eliminar el bleed del bombo.',
        check: (s) => s.channels[2].hpfEnabled && s.channels[2].hpfFreq >= 200,
      },
      {
        id: 'eq-vox-cut',
        label: 'Atenúa al menos -2.5 dB en medios-graves (200–450 Hz) de la Voz Lead',
        hint: 'En el gráfico EQ de CH 09, baja el nodo L-MID (alrededor de 300 Hz) para quitar el sonido encajonado.',
        check: (s) =>
          s.channels[8].eq.enabled &&
          s.channels[8].eq.bands.some(
            (b) => b.enabled && b.frequency >= 180 && b.frequency <= 500 && b.gain <= -2.5
          ),
      },
    ],
  },
  {
    id: 'ex-gate-snare',
    title: '2. Control de Bleed con Puerta de Ruido (Gate)',
    level: 'Básico',
    category: 'Dinámica',
    summary:
      'El canal de Caja (CH 02) tiene filtración constante del Hi-Hat. Configura el Noise Gate para abrir únicamente en los golpes de caja y atenuar el sangrado entre golpes.',
    steps: [
      {
        id: 'gate-on',
        label: 'Activa el Gate en CH 02 (Caja)',
        hint: 'Selecciona CH 02 y pulsa el botón ON en el módulo Gate.',
        check: (s) => s.channels[1].gate.enabled,
      },
      {
        id: 'gate-thresh',
        label: 'Ajusta el Threshold del Gate entre -38 dB y -16 dB',
        hint: 'Pon SOLO en CH 02 para escuchar el sangrado del Hi-Hat y sube Threshold hasta que solo pasen los golpes de caja.',
        check: (s) =>
          s.channels[1].gate.enabled &&
          s.channels[1].gate.threshold >= -38 &&
          s.channels[1].gate.threshold <= -16,
      },
      {
        id: 'gate-range',
        label: 'Configura Range de atenuación de al menos -20 dB y Attack rápido (≤ 5 ms)',
        hint: 'Un ataque rápido (< 5 ms) preserva el transitorio inicial de la baqueta.',
        check: (s) =>
          s.channels[1].gate.enabled &&
          s.channels[1].gate.range <= -20 &&
          s.channels[1].gate.attack <= 5,
      },
    ],
  },
  {
    id: 'ex-comp-bass-vox',
    title: '3. Control Dinámico en Bajo y Voz',
    level: 'Intermedio',
    category: 'Dinámica',
    summary:
      'El Bajo tiene picos muy agresivos y la Voz varía de intensidad. Aplica compresión controlada con compensación de ganancia (Makeup).',
    steps: [
      {
        id: 'comp-bass',
        label: 'Activa el Compresor en CH 05 (Bajo) con Ratio ≥ 3:1 y Threshold ≤ -15 dB',
        hint: 'Observa el medidor naranja GR (Gain Reduction) comprimiendo los golpes más fuertes del bajo.',
        check: (s) =>
          s.channels[4].compressor.enabled &&
          s.channels[4].compressor.ratio >= 3 &&
          s.channels[4].compressor.threshold <= -15,
      },
      {
        id: 'comp-vox',
        label: 'Activa el Compresor en CH 09 (Voz Lead) con Ratio ≥ 3:1 y Makeup ≥ +2 dB',
        hint: 'Comprime la voz y compensa el volumen perdido usando Makeup Gain.',
        check: (s) =>
          s.channels[8].compressor.enabled &&
          s.channels[8].compressor.ratio >= 3 &&
          s.channels[8].compressor.makeup >= 2,
      },
    ],
  },
  {
    id: 'ex-subgroup-drums',
    title: '4. Subgrupo de Batería con Compresión de Bus',
    level: 'Intermedio',
    category: 'Ruteo & Subgrupos',
    summary:
      'Agrupa los 4 canales de batería (CH 01–04) en el Subgrupo 1, desasígnalos del Master LR directo para evitar doble suma, y procesa el kit en bloque.',
    steps: [
      {
        id: 'sub-assign',
        label: 'Asigna CH 01, 02, 03 y 04 al bus SUB 1',
        hint: 'En la pestaña Ruteo o en cada canal, activa el botón SUB 1 para Bombo, Caja, Hi-Hat y Overheads.',
        check: (s) => [0, 1, 2, 3].every((i) => s.channels[i].routing.subgroups[0]),
      },
      {
        id: 'sub-unassign-lr',
        label: 'Desasigna CH 01–04 del envío directo a Main LR',
        hint: 'Si dejas LR activo y SUB 1 también va a LR, sumarás la batería dos veces (compresión paralela involuntaria).',
        check: (s) => [0, 1, 2, 3].every((i) => !s.channels[i].routing.lr),
      },
      {
        id: 'sub-comp',
        label: 'Activa el Compresor de Bus en SUB 1 (Ratio ≥ 2:1)',
        hint: 'Cambia al banco SUB / AUX / FX, selecciona SUB 1 y activa su compresor para cohesionar la batería.',
        check: (s) => s.subgroups[0].compressor.enabled && s.subgroups[0].compressor.ratio >= 2,
      },
    ],
  },
  {
    id: 'ex-monitor-aux-eq',
    title: '5. Mezcla de Monitores Pre-Fader + Ecualización de Envío',
    level: 'Avanzado',
    category: 'Envíos & Monitores',
    summary:
      'Prepara la cuña del cantante en AUX 1 usando Sends on Faders en modo PRE-Fader, ecualiza el envío con el GEQ de 15 bandas para evitar acoples y audiciónalo con AFL.',
    steps: [
      {
        id: 'aux1-send-vox',
        label: 'Envía CH 09 (Voz Lead) a AUX 1 en modo PRE-Fader (≥ -6 dB)',
        hint: 'Pulsa "SOF: AUX 1" en la barra de Sends on Faders y sube el fader ámbar del CH 09.',
        check: (s) => {
          const send = s.channels[8].auxSends[0];
          return send.enabled && send.preFader && faderPosToDb(send.level) >= -6;
        },
      },
      {
        id: 'aux1-send-support',
        label: 'Envía al menos un instrumento de referencia (Bajo o Teclado) a AUX 1 en PRE-Fader',
        hint: 'Con SOF AUX 1 activo, sube ligeramente CH 05 (Bajo) o CH 08 (Teclado).',
        check: (s) =>
          [4, 7].some((idx) => {
            const send = s.channels[idx].auxSends[0];
            return send.enabled && send.preFader && faderPosToDb(send.level) >= -18;
          }),
      },
      {
        id: 'aux1-eq',
        label: 'Ecualiza la salida de AUX 1 (activa GEQ o corta ≥ 3 dB en zona de acople 1.6–4 kHz)',
        hint: 'Selecciona el bus AUX 1, abre su EQ Gráfico de 15 bandas (GEQ), actívalo y recorta 2.5 kHz o 4 kHz.',
        check: (s) => {
          const aux = s.auxes[0];
          const geqCut =
            aux.geq.enabled &&
            [9, 10, 11].some((bandIdx) => (aux.geq.gains[bandIdx] ?? 0) <= -3);
          const peqCut =
            aux.eq.enabled &&
            aux.eq.bands.some((b) => b.enabled && b.frequency >= 1200 && b.frequency <= 5000 && b.gain <= -3);
          return geqCut || peqCut;
        },
      },
    ],
  },
  {
    id: 'ex-fx-postfader',
    title: '6. Envíos FX Post-Fader (Reverb & Delay)',
    level: 'Intermedio',
    category: 'Efectos',
    summary:
      'Crea profundidad espacial enviando Voz Lead y Caja a FX 1 Reverb y Guitarra Lead a FX 2 Delay en modo POST-Fader para mantener la proporción seco/mojado al mover los faders.',
    steps: [
      {
        id: 'fx1-vox',
        label: 'Envía CH 09 (Voz Lead) a FX 1 Reverb en modo POST-Fader (≥ -12 dB)',
        hint: 'Activa "SOF: FX 1" y sube el fader morado de CH 09. Verifica que el envío esté en POST.',
        check: (s) => {
          const send = s.channels[8].fxSends[0];
          return send.enabled && !send.preFader && faderPosToDb(send.level) >= -12;
        },
      },
      {
        id: 'fx1-snare',
        label: 'Envía CH 02 (Caja) a FX 1 Reverb en modo POST-Fader (≥ -15 dB)',
        hint: 'Un toque de Reverb Hall/Plate en la caja da dimensión a toda la batería.',
        check: (s) => {
          const send = s.channels[1].fxSends[0];
          return send.enabled && !send.preFader && faderPosToDb(send.level) >= -15;
        },
      },
      {
        id: 'fx2-gtr',
        label: 'Envía CH 07 (Guit. Lead) o CH 09 (Voz) a FX 2 Delay en POST-Fader',
        hint: 'Activa "SOF: FX 2" y sube el envío en CH 07 o CH 09.',
        check: (s) =>
          [6, 8].some((idx) => {
            const send = s.channels[idx].fxSends[1];
            return send.enabled && !send.preFader && faderPosToDb(send.level) >= -15;
          }),
      },
    ],
  },
];
