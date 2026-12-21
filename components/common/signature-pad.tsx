"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

/** Draw a signature; Save turns it into a PNG data URL. */
export function SignaturePad({ disabled, onSave }: { disabled?: boolean; onSave: (image: string) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [empty, setEmpty] = useState(true);

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const ctx = el.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, el.width, el.height);
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 2.2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
  }, []);

  const pos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const el = canvas.current!;
    const box = el.getBoundingClientRect();
    return { x: ((e.clientX - box.left) / box.width) * el.width, y: ((e.clientY - box.top) / box.height) * el.height };
  };

  return (
    <div className="space-y-2">
      <canvas
        ref={canvas}
        width={480}
        height={160}
        className="h-28 w-full touch-none rounded-lg border bg-white"
        aria-label="Sign here"
        onPointerDown={(e) => {
          if (disabled) return;
          drawing.current = true;
          const ctx = canvas.current?.getContext("2d");
          const p = pos(e);
          ctx?.beginPath();
          ctx?.moveTo(p.x, p.y);
          canvas.current?.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!drawing.current || disabled) return;
          const ctx = canvas.current?.getContext("2d");
          const p = pos(e);
          ctx?.lineTo(p.x, p.y);
          ctx?.stroke();
          setEmpty(false);
        }}
        onPointerUp={() => {
          drawing.current = false;
        }}
      />
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          disabled={disabled || empty}
          onClick={() => {
            const image = canvas.current?.toDataURL("image/png");
            if (image) onSave(image);
          }}
        >
          Use this signature
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={disabled}
          onClick={() => {
            const el = canvas.current;
            const ctx = el?.getContext("2d");
            if (!el || !ctx) return;
            ctx.fillStyle = "#ffffff";
            ctx.fillRect(0, 0, el.width, el.height);
            setEmpty(true);
          }}
        >
          Clear
        </Button>
      </div>
    </div>
  );
}
