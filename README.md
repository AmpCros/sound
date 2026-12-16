# SoundDesk Lab — Simulador de Mesa Digital de Sonido

Aplicación web interactiva de consola digital de 16 canales pensada para la formación de alumnos en flujos de trabajo de sonido en directo (**Web Audio API + AudioWorklet**).

## Características principales

- **16 canales de entrada independientes** con carga de pistas de audio propias (WAV, MP3, FLAC, OGG, M4A) por clic o arrastrando sobre cada canal, más **Banda Demo sincronizada de 10 pistas** integrada.
- **Channel Strip completo por canal:** Gain/Trim, inversión de polaridad (`Ø`), HPF (`20–400 Hz`), Noise Gate, Compresor VCA con curva y medidor GR, EQ paramétrica de 4 bandas con RTA FFT en vivo, Pan, Mute y Solo (`PFL/AFL`).
- **Ruteo real de directo:** 4 Subgrupos con compresor y EQ de bus, 4 Envíos Aux/Monitores (**PRE/POST Fader** + **EQ Gráfico de 15 bandas con RTA por banda** + EQ Paramétrica + Limitador + escucha **AFL**), 2 Motores FX (**Reverb de convolución** y **Delay Stereo/Ping-Pong con Tap Tempo**) y modo **Sends on Faders (SOF)**.
- **Simulador de Acoples (Ring-Out Trainer):** genera acoples acústicos controlados en el bus de monitor seleccionado (`AUX 1–4`) que reaccionan en tiempo real al recorte de EQ/GEQ del alumno, con 3 niveles de dificultad y métrica de tiempo y precisión.
- **Inspector de Flujo de Señal en vivo**, **Prácticas Guiadas**, **Modo Examen** (cronómetro, sin pistas, calificación automática sobre 10, acta HTML imprimible y exportación de escena `.json`) y **Generador OSC (`1 kHz` / Ruido Rosa)**.

## Desarrollo local

```bash
npm install
npm run dev
```

## Publicar gratis en GitHub Pages

El proyecto ya incluye `base: './'` en `vite.config.ts` y el workflow automático en `.github/workflows/deploy-pages.yml`.

1. Crea un repositorio nuevo en GitHub (por ejemplo `sounddesk-lab`).
2. Inicializa Git y sube el código a la rama `main`:
   ```bash
   git init
   git branch -M main
   git add .
   git commit -m "Initial SoundDesk Lab digital console simulator"
   git remote add origin https://github.com/TU_USUARIO/sounddesk-lab.git
   git push -u origin main
   ```
3. En GitHub, abre **Settings → Pages → Build and deployment → Source** y selecciona **GitHub Actions**.
4. En ~1 minuto tu simulador estará publicado en `https://TU_USUARIO.github.io/sounddesk-lab/` listo para que tus alumnos entren desde cualquier ordenador o tablet (HTTPS habilita Web Audio y AudioWorklet automáticamente).
