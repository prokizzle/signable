"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";
import SignaturePadLib from "signature_pad";

export type SignatureMode = "draw" | "type";

export interface CapturedSignature {
  /** `data:image/png;base64,...` of the canvas. Pass to `pngFromDataUrl` for PDF signing. */
  dataUrl: string;
  type: "drawn" | "typed";
}

export interface SignaturePadLabels {
  draw: ReactNode;
  type: ReactNode;
  clear: ReactNode;
  typePlaceholder: string;
  typeInput: string;
  canvas: string;
}

export interface SignaturePadClassNames {
  root?: string;
  modes?: string;
  modeButton?: string;
  canvasWrapper?: string;
  canvas?: string;
  input?: string;
  clearButton?: string;
}

export interface SignaturePadProps {
  /** Called after every stroke or keystroke, with `null` once the pad is empty. */
  onChange: (signature: CapturedSignature | null) => void;
  /** Prefills the typed signature. */
  defaultName?: string;
  /** Which modes to offer. Default both, draw first. */
  modes?: readonly SignatureMode[];
  /** CSS font for typed signatures. Default an italic serif. */
  typedFont?: string;
  penColor?: string;
  backgroundColor?: string;
  labels?: Partial<SignaturePadLabels>;
  classNames?: SignaturePadClassNames;
}

const DEFAULT_LABELS: SignaturePadLabels = {
  draw: "Draw",
  type: "Type",
  clear: "Clear",
  typePlaceholder: "Type your full name",
  typeInput: "Type your signature",
  canvas: "Signature area",
};

/**
 * An unstyled signature pad: draw with a pointer, or type a name rendered in a script-like font.
 * Every element takes a class name, and the active mode button carries `data-active`.
 */
export function SignaturePad({
  onChange,
  defaultName = "",
  modes = ["draw", "type"],
  typedFont = 'italic 32px Georgia, "Times New Roman", serif',
  penColor = "rgb(0, 0, 0)",
  backgroundColor = "rgb(255, 255, 255)",
  labels,
  classNames = {},
}: SignaturePadProps) {
  const text = { ...DEFAULT_LABELS, ...labels };
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const padRef = useRef<SignaturePadLib | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const [mode, setMode] = useState<SignatureMode>(modes[0] ?? "draw");
  const [typedName, setTypedName] = useState(defaultName);
  const [isEmpty, setIsEmpty] = useState(true);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    // Size the backing store for the device pixel ratio, then draw in CSS pixels.
    const ratio = Math.max(window.devicePixelRatio || 1, 1);
    canvas.width = canvas.offsetWidth * ratio;
    canvas.height = canvas.offsetHeight * ratio;
    canvas.getContext("2d")?.scale(ratio, ratio);

    const pad = new SignaturePadLib(canvas, { backgroundColor, penColor });
    pad.addEventListener("endStroke", () => {
      setIsEmpty(pad.isEmpty());
      onChangeRef.current({ dataUrl: pad.toDataURL("image/png"), type: "drawn" });
    });
    padRef.current = pad;
    return () => pad.off();
  }, [backgroundColor, penColor]);

  function paintTyped(name: string) {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    // The context is already scaled by the pixel ratio, so use CSS-pixel coordinates.
    const width = canvas.offsetWidth;
    const height = canvas.offsetHeight;
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = backgroundColor;
    ctx.fillRect(0, 0, width, height);
    if (!name.trim()) {
      setIsEmpty(true);
      onChangeRef.current(null);
      return;
    }
    ctx.font = typedFont;
    ctx.fillStyle = penColor;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(name, width / 2, height / 2);
    setIsEmpty(false);
    onChangeRef.current({ dataUrl: canvas.toDataURL("image/png"), type: "typed" });
  }

  function clear() {
    padRef.current?.clear();
    setIsEmpty(true);
    setTypedName(defaultName);
    onChangeRef.current(null);
  }

  function switchMode(next: SignatureMode) {
    setMode(next);
    padRef.current?.clear();
    if (next === "draw") {
      padRef.current?.on();
      setIsEmpty(true);
      onChangeRef.current(null);
    } else {
      padRef.current?.off();
      paintTyped(typedName);
    }
  }

  return (
    <div className={classNames.root}>
      {modes.length > 1 && (
        <div className={classNames.modes}>
          {modes.map((m) => (
            <button
              key={m}
              type="button"
              className={classNames.modeButton}
              data-active={mode === m || undefined}
              aria-pressed={mode === m}
              onClick={() => switchMode(m)}
            >
              {m === "draw" ? text.draw : text.type}
            </button>
          ))}
        </div>
      )}

      <div className={classNames.canvasWrapper}>
        <canvas
          ref={canvasRef}
          className={classNames.canvas}
          aria-label={text.canvas}
          style={{ touchAction: "none", pointerEvents: mode === "type" ? "none" : undefined }}
        />
      </div>

      {mode === "type" && (
        <input
          type="text"
          className={classNames.input}
          placeholder={text.typePlaceholder}
          aria-label={text.typeInput}
          value={typedName}
          onChange={(event) => {
            setTypedName(event.target.value);
            paintTyped(event.target.value);
          }}
        />
      )}

      <button type="button" className={classNames.clearButton} onClick={clear} disabled={isEmpty}>
        {text.clear}
      </button>
    </div>
  );
}
