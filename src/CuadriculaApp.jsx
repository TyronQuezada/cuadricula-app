import React, { useState, useRef, useEffect, useCallback } from "react";

/**
 * ─────────────────────────────────────────────────────────────────────────
 *  CUADRICULA — App para cuadricular una imagen y transferirla a una hoja
 * ─────────────────────────────────────────────────────────────────────────
 *
 * CAMBIOS EN ESTA VERSIÓN respecto a la anterior:
 *
 *  1) Interfaz "HUD" / blueprint: fondo oscuro con un patrón de grilla
 *     de fondo (encaja con el concepto de la app), tarjetas tipo "vidrio"
 *     (glassmorphism) y acentos en cian/violeta con resplandor (glow).
 *
 *  2) Los cm por celda ahora son EDITABLES. Antes "Cada celda debe medir
 *     X cm x Y cm" era solo texto calculado a partir de columnas/filas.
 *     Ahora podés escribir directamente "quiero celdas de 3 cm" y la app
 *     recalcula las columnas/filas necesarias para que la hoja quede
 *     dividida en celdas de ese tamaño exacto. Es un flujo de datos
 *     "inverso" al que había antes — lo explico en el punto 7 del código.
 *
 * El resto de la lógica (subir imagen, dibujar en canvas, arrastrar con
 * el mouse, descargar) es la misma que ya conocés.
 */

export default function CuadriculaApp() {
  // ───────────────────────────────────────────────────────────────────
  // 1) ESTADO DEL COMPONENTE
  // ───────────────────────────────────────────────────────────────────
  const [paperWidthCm, setPaperWidthCm] = useState(21);
  const [paperHeightCm, setPaperHeightCm] = useState(29.7);

  const [imgObj, setImgObj] = useState(null);

  const [gridCols, setGridCols] = useState(7);
  const [gridRows, setGridRows] = useState(7);

  // Color de las líneas de la cuadrícula. Los inputs type="color" del
  // navegador siempre trabajan en formato hexadecimal (ej: "#22d3ee"),
  // por eso lo guardamos así en vez de como rgba.
  const [gridColor, setGridColor] = useState("#22d3ee");

  const [isDragging, setIsDragging] = useState(false);
  const [fileName, setFileName] = useState("");

  const canvasRef = useRef(null);
  const dragStartRef = useRef({ x: 0, y: 0, cols: 0, rows: 0 });

  const PX_PER_STEP = 18;
  const MIN_CELLS = 2;
  const MAX_CELLS = 60;

  const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

  // El input type="color" nos da un hex ("#22d3ee"). El canvas acepta
  // hex directo, pero nosotros queremos controlar también la opacidad
  // (las líneas internas un poco más transparentes que el marco
  // exterior), y para eso conviene convertir a formato rgba().
  // Separamos el hex en sus 3 componentes (rojo, verde, azul) leyendo
  // de a 2 caracteres y convirtiéndolos de base16 a base10 con parseInt.
  const hexToRgba = (hex, alpha) => {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  };

  // ───────────────────────────────────────────────────────────────────
  // 2) SUBIR IMAGEN (sin cambios respecto a la v1)
  // ───────────────────────────────────────────────────────────────────
  const handleImageUpload = (event) => {
    const file = event.target.files[0];
    if (!file) return;

    setFileName(file.name);
    const reader = new FileReader();

    reader.onload = (readerEvent) => {
      const image = new Image();
      image.onload = () => setImgObj(image);
      image.src = readerEvent.target.result;
    };

    reader.readAsDataURL(file);
  };

  // ───────────────────────────────────────────────────────────────────
  // 3) DIBUJAR EN EL CANVAS
  // ───────────────────────────────────────────────────────────────────
  const drawCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !imgObj) return;

    const ctx = canvas.getContext("2d");
    const MAX_SIDE = 1400;
    let { width, height } = imgObj;
    if (width > MAX_SIDE || height > MAX_SIDE) {
      const scale = MAX_SIDE / Math.max(width, height);
      width = Math.round(width * scale);
      height = Math.round(height * scale);
    }

    canvas.width = width;
    canvas.height = height;

    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(imgObj, 0, 0, width, height);

    // Las líneas internas van con el color elegido por el usuario, un
    // poco transparentes para no tapar del todo la imagen de abajo.
    ctx.strokeStyle = hexToRgba(gridColor, 0.9);
    ctx.lineWidth = Math.max(1, width / 700);

    for (let i = 1; i < gridCols; i++) {
      const x = (width / gridCols) * i;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }

    for (let j = 1; j < gridRows; j++) {
      const y = (height / gridRows) * j;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }

    // El marco exterior va con el mismo color pero 100% opaco, para que
    // se note el límite de la hoja con más fuerza.
    ctx.strokeStyle = hexToRgba(gridColor, 1);
    ctx.lineWidth = Math.max(1.5, width / 500);
    ctx.strokeRect(0, 0, width, height);
  }, [imgObj, gridCols, gridRows, gridColor]);

  useEffect(() => {
    drawCanvas();
  }, [drawCanvas]);

  // ───────────────────────────────────────────────────────────────────
  // 4) ARRASTRAR CON EL MOUSE (sin cambios de lógica respecto a la v1)
  // ───────────────────────────────────────────────────────────────────
  const handleMouseDown = (event) => {
    setIsDragging(true);
    dragStartRef.current = {
      x: event.clientX,
      y: event.clientY,
      cols: gridCols,
      rows: gridRows,
    };
  };

  useEffect(() => {
    if (!isDragging) return;

    const handleMouseMove = (event) => {
      const { x, y, cols, rows } = dragStartRef.current;
      const deltaX = event.clientX - x;
      const deltaY = event.clientY - y;

      setGridCols(clamp(cols + Math.round(deltaX / PX_PER_STEP), MIN_CELLS, MAX_CELLS));
      setGridRows(clamp(rows + Math.round(deltaY / PX_PER_STEP), MIN_CELLS, MAX_CELLS));
    };

    const handleMouseUp = () => setIsDragging(false);

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };
  }, [isDragging]);

  // ───────────────────────────────────────────────────────────────────
  // 5) DESCARGAR
  // ───────────────────────────────────────────────────────────────────
  const handleDownload = () => {
    const canvas = canvasRef.current;
    if (!canvas || !imgObj) return;

    const link = document.createElement("a");
    link.download = "imagen-cuadriculada.png";
    link.href = canvas.toDataURL("image/png");
    link.click();
  };

  // ───────────────────────────────────────────────────────────────────
  // 6) CÁLCULOS DERIVADOS: cm por celda a partir de columnas/filas
  // ───────────────────────────────────────────────────────────────────
  // Este es el flujo "normal": columnas/filas -> cm por celda.
  // Lo usamos para MOSTRAR el valor en los inputs editables de abajo.
  const cmPerCellWidth = paperWidthCm / gridCols;
  const cmPerCellHeight = paperHeightCm / gridRows;

  // ───────────────────────────────────────────────────────────────────
  // 7) FLUJO INVERSO: cm por celda -> columnas/filas
  // ───────────────────────────────────────────────────────────────────
  // Acá está lo nuevo. El usuario puede escribir "quiero celdas de 3cm"
  // y nosotros despejamos la cantidad de columnas necesaria:
  //
  //     columnas = ancho_hoja / cm_por_celda
  //
  // Redondeamos porque la cantidad de columnas tiene que ser un entero
  // (no se puede dibujar "6.4 columnas"). Como consecuencia, el cm
  // que se termina viendo puede variar levemente del que tipeaste
  // (ej: pediste 3.00 cm y con 7 columnas en una hoja de 21cm da
  // exactamente 3.00, pero con otros tamaños de hoja puede quedar
  // 2.98 o 3.02). Es el mismo redondeo que harías a mano con una regla.
  const handleCellWidthCmChange = (value) => {
    const cm = parseFloat(value);
    // Si el usuario borró el campo o escribió algo inválido, no hacemos
    // nada todavía (evita dividir por 0 o por NaN).
    if (!cm || cm <= 0) return;

    const newCols = clamp(Math.round(paperWidthCm / cm), MIN_CELLS, MAX_CELLS);
    setGridCols(newCols);
  };

  const handleCellHeightCmChange = (value) => {
    const cm = parseFloat(value);
    if (!cm || cm <= 0) return;

    const newRows = clamp(Math.round(paperHeightCm / cm), MIN_CELLS, MAX_CELLS);
    setGridRows(newRows);
  };

  const paperPresets = [
    { label: "A4 · 21 x 29.7 cm", w: 21, h: 29.7 },
    { label: "Carta · 21.6 x 27.9 cm", w: 21.6, h: 27.9 },
    { label: "A3 · 29.7 x 42 cm", w: 29.7, h: 42 },
    { label: "Cuadrada · 30 x 30 cm", w: 30, h: 30 },
  ];

  // ───────────────────────────────────────────────────────────────────
  // 8) RENDER
  // ───────────────────────────────────────────────────────────────────
  return (
    <div
      className="min-h-screen w-full bg-[#05070d] text-slate-200 flex flex-col items-center py-10 px-4 font-sans relative overflow-hidden"
      style={{
        // Patrón de grilla de fondo: son dos gradientes lineales repetidos,
        // uno vertical y otro horizontal, muy tenues. Encaja con el tema
        // "cuadrícula" de toda la app.
        backgroundImage:
          "linear-gradient(rgba(34,211,238,0.06) 1px, transparent 1px), linear-gradient(90deg, rgba(34,211,238,0.06) 1px, transparent 1px)",
        backgroundSize: "34px 34px",
      }}
    >
      {/* Resplandor ambiental detrás del contenido */}
      <div className="pointer-events-none absolute -top-40 left-1/2 -translate-x-1/2 w-[700px] h-[700px] bg-cyan-500/10 rounded-full blur-[120px]" />

      {/* Encabezado */}
      <div className="w-full max-w-6xl mb-8 relative z-10">
        <p className="text-[11px] tracking-[0.3em] uppercase text-cyan-400 font-semibold mb-2">
          // Método de la cuadrícula
        </p>
        <h1 className="text-4xl font-bold bg-gradient-to-r from-cyan-300 via-slate-100 to-violet-400 bg-clip-text text-transparent tracking-tight">
          Cuadricula tu referencia
        </h1>
        <p className="text-sm text-slate-400 mt-2 max-w-lg">
          Sube una imagen, define tu hoja y arrastra sobre el lienzo para
          calibrar la grilla en tiempo real.
        </p>
      </div>

      <div className="w-full max-w-6xl grid grid-cols-1 md:grid-cols-[300px_1fr] gap-6 relative z-10">
        {/* ─────────── PANEL DE CONTROLES ─────────── */}
        <div className="bg-white/[0.03] backdrop-blur-xl border border-cyan-400/20 rounded-2xl p-5 h-fit space-y-6 shadow-[0_0_40px_-15px_rgba(34,211,238,0.3)]">
          {/* 1. Subir imagen */}
          <div>
            <label className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-cyan-400 mb-2">
              <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 shadow-[0_0_8px_2px_rgba(34,211,238,0.6)]" />
              Imagen de referencia
            </label>
            <input
              type="file"
              accept="image/*"
              onChange={handleImageUpload}
              className="block w-full text-xs text-slate-300 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border file:border-cyan-400/30 file:bg-cyan-400/10 file:text-cyan-300 file:text-xs file:font-semibold hover:file:bg-cyan-400/20 cursor-pointer"
            />
            {fileName && (
              <p className="text-[11px] text-slate-500 mt-1.5 truncate font-mono">
                {fileName}
              </p>
            )}
          </div>

          {/* 2. Tamaño de la hoja */}
          <div>
            <label className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-cyan-400 mb-2">
              <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 shadow-[0_0_8px_2px_rgba(34,211,238,0.6)]" />
              Tamaño de hoja
            </label>

            <select
              className="w-full border border-white/10 rounded-lg px-2 py-2 text-xs mb-2 bg-black/30 text-slate-300 focus:outline-none focus:border-cyan-400/50"
              onChange={(e) => {
                const preset = paperPresets[e.target.value];
                if (!preset) return;
                setPaperWidthCm(preset.w);
                setPaperHeightCm(preset.h);
              }}
              defaultValue=""
            >
              <option value="" disabled>
                Tamaños comunes...
              </option>
              {paperPresets.map((p, i) => (
                <option key={p.label} value={i}>
                  {p.label}
                </option>
              ))}
            </select>

            <div className="flex gap-2">
              <div className="flex-1">
                <span className="text-[10px] text-slate-500 uppercase tracking-wide">
                  Ancho
                </span>
                <input
                  type="number"
                  min="1"
                  step="0.1"
                  value={paperWidthCm}
                  onChange={(e) => setPaperWidthCm(Number(e.target.value))}
                  className="w-full border border-white/10 rounded-lg px-2 py-1.5 text-sm font-mono bg-black/30 text-slate-100 focus:outline-none focus:border-cyan-400/50"
                />
              </div>
              <div className="flex-1">
                <span className="text-[10px] text-slate-500 uppercase tracking-wide">
                  Alto
                </span>
                <input
                  type="number"
                  min="1"
                  step="0.1"
                  value={paperHeightCm}
                  onChange={(e) => setPaperHeightCm(Number(e.target.value))}
                  className="w-full border border-white/10 rounded-lg px-2 py-1.5 text-sm font-mono bg-black/30 text-slate-100 focus:outline-none focus:border-cyan-400/50"
                />
              </div>
            </div>
          </div>

          {/* 3. Columnas y filas */}
          <div>
            <label className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-cyan-400 mb-2">
              <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 shadow-[0_0_8px_2px_rgba(34,211,238,0.6)]" />
              Columnas y filas
            </label>

            <div className="mb-3">
              <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                <span>Columnas</span>
                <span className="font-mono text-cyan-300">{gridCols}</span>
              </div>
              <input
                type="range"
                min={MIN_CELLS}
                max={MAX_CELLS}
                value={gridCols}
                onChange={(e) => setGridCols(Number(e.target.value))}
                className="w-full accent-cyan-400"
              />
            </div>

            <div>
              <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                <span>Filas</span>
                <span className="font-mono text-cyan-300">{gridRows}</span>
              </div>
              <input
                type="range"
                min={MIN_CELLS}
                max={MAX_CELLS}
                value={gridRows}
                onChange={(e) => setGridRows(Number(e.target.value))}
                className="w-full accent-cyan-400"
              />
            </div>

            <p className="text-[10px] text-slate-500 mt-2 leading-relaxed">
              También podés arrastrar directo sobre el lienzo para ajustar
              la grilla.
            </p>
          </div>

          {/* 4. Color de la cuadrícula */}
          <div>
            <label className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-cyan-400 mb-2">
              <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 shadow-[0_0_8px_2px_rgba(34,211,238,0.6)]" />
              Color de la cuadrícula
            </label>

            <div className="flex items-center gap-3">
              {/* input type="color" abre el selector nativo del sistema
                  operativo/navegador. Es el input más simple posible
                  para elegir un color: el value siempre es un hex. */}
              <input
                type="color"
                value={gridColor}
                onChange={(e) => setGridColor(e.target.value)}
                className="w-10 h-10 rounded-lg border border-white/10 bg-black/30 cursor-pointer"
              />
              <span className="text-xs font-mono text-slate-400 uppercase">
                {gridColor}
              </span>
            </div>

            {/* Swatches rápidos: botones que simplemente llaman a
                setGridColor con un valor fijo. Sirven de atajo para no
                tener que abrir el selector nativo cada vez. */}
            <div className="flex gap-2 mt-3">
              {["#22d3ee", "#f472b6", "#a3e635", "#f97316", "#ffffff", "#000000"].map(
                (color) => (
                  <button
                    key={color}
                    type="button"
                    onClick={() => setGridColor(color)}
                    style={{ backgroundColor: color }}
                    className={`w-6 h-6 rounded-full border-2 transition-transform hover:scale-110 ${
                      gridColor === color
                        ? "border-white scale-110"
                        : "border-white/20"
                    }`}
                    aria-label={`Color ${color}`}
                  />
                )
              )}
            </div>
          </div>

          {/* 5. Resultado — AHORA EDITABLE */}
          <div className="bg-cyan-400/[0.06] border border-cyan-400/25 rounded-xl p-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-cyan-300 mb-3">
              Cuadricula tu hoja así
            </p>

            <div className="flex items-center gap-2 mb-2">
              <input
                type="number"
                step="0.01"
                min="0.1"
                // key fuerza a React a "reiniciar" el input cuando el valor
                // calculado cambia por otra vía (sliders/arrastre), para
                // que siempre muestre el número correcto.
                key={`w-${cmPerCellWidth.toFixed(2)}`}
                defaultValue={cmPerCellWidth.toFixed(2)}
                onChange={(e) => handleCellWidthCmChange(e.target.value)}
                className="w-20 border border-white/10 rounded-lg px-2 py-1.5 text-sm font-mono bg-black/30 text-cyan-300 focus:outline-none focus:border-cyan-400/60 text-center"
              />
              <span className="text-xs text-slate-400">cm ancho ×</span>
              <input
                type="number"
                step="0.01"
                min="0.1"
                key={`h-${cmPerCellHeight.toFixed(2)}`}
                defaultValue={cmPerCellHeight.toFixed(2)}
                onChange={(e) => handleCellHeightCmChange(e.target.value)}
                className="w-20 border border-white/10 rounded-lg px-2 py-1.5 text-sm font-mono bg-black/30 text-cyan-300 focus:outline-none focus:border-cyan-400/60 text-center"
              />
              <span className="text-xs text-slate-400">cm alto</span>
            </div>

            <p className="text-[11px] text-slate-500">
              {gridCols} columnas × {gridRows} filas, sobre una hoja de{" "}
              {paperWidthCm} × {paperHeightCm} cm.
            </p>
          </div>

          {/* 6. Descargar */}
          <button
            onClick={handleDownload}
            disabled={!imgObj}
            className="w-full bg-gradient-to-r from-cyan-400 to-violet-500 text-black text-sm font-bold py-2.5 rounded-lg disabled:opacity-30 disabled:cursor-not-allowed hover:brightness-110 transition-all shadow-[0_0_25px_-8px_rgba(34,211,238,0.7)]"
          >
            Descargar imagen cuadriculada
          </button>
        </div>

        {/* ─────────── VISTA PREVIA / CANVAS ─────────── */}
        <div className="bg-white/[0.02] backdrop-blur-xl border border-cyan-400/20 rounded-2xl p-4 shadow-[0_0_40px_-15px_rgba(34,211,238,0.2)] flex items-center justify-center min-h-[420px] relative">
          {!imgObj ? (
            <p className="text-sm text-slate-500 text-center px-6 font-mono">
              &gt; esperando imagen...
            </p>
          ) : (
            <div className="relative">
              {/* Esquinas tipo "visor" (detalle HUD) */}
              <span className="absolute -top-2 -left-2 w-5 h-5 border-t-2 border-l-2 border-cyan-400" />
              <span className="absolute -top-2 -right-2 w-5 h-5 border-t-2 border-r-2 border-cyan-400" />
              <span className="absolute -bottom-2 -left-2 w-5 h-5 border-b-2 border-l-2 border-cyan-400" />
              <span className="absolute -bottom-2 -right-2 w-5 h-5 border-b-2 border-r-2 border-cyan-400" />

              <canvas
                ref={canvasRef}
                onMouseDown={handleMouseDown}
                className="max-w-full max-h-[75vh] rounded-lg cursor-grab active:cursor-grabbing border border-cyan-400/30"
                style={{ userSelect: "none" }}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}