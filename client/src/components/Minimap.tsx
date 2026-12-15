import { useEffect, useRef } from 'react';
import { Card } from '@astryxdesign/core/Card';
import type { CardData, ViewportData } from '../types';

interface MinimapProps {
  cards: CardData[];
  viewport: ViewportData;
  viewportSize: { width: number; height: number };
  visible: boolean;
}

export function Minimap({
  cards,
  viewport,
  viewportSize,
  visible,
}: MinimapProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const boxRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!visible) return;
    const canvas = canvasRef.current;
    const box = boxRef.current;
    if (!canvas || !box) return;

    const width = 164;
    const height = 100;
    canvas.width = width * 2;
    canvas.height = height * 2;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const xs = cards.map((c) => c.x);
    const ys = cards.map((c) => c.y);
    const minX = Math.min(...xs, 0) - 200;
    const maxX = Math.max(...xs, 1200) + 400;
    const minY = Math.min(...ys, 0) - 200;
    const maxY = Math.max(...ys, 800) + 400;

    const worldW = maxX - minX;
    const worldH = maxY - minY;
    const scale = Math.min(width / worldW, height / worldH) * 0.9;
    const offX = (width - worldW * scale) / 2;
    const offY = (height - worldH * scale) / 2;

    cards.forEach((c) => {
      const cx = (c.x - minX) * scale + offX;
      const cy = (c.y - minY) * scale + offY;
      ctx.fillStyle = c.borderColor && c.borderColor !== '#e5e7eb' ? c.borderColor : '#6366f1';
      ctx.beginPath();
      ctx.roundRect(cx, cy, Math.max(7, 240 * scale), Math.max(4, 130 * scale), 2);
      ctx.fill();
    });

    const vx = (-viewport.x / viewport.zoom - minX) * scale + offX;
    const vy = (-viewport.y / viewport.zoom - minY) * scale + offY;
    const vw = (viewportSize.width / viewport.zoom) * scale;
    const vh = (viewportSize.height / viewport.zoom) * scale;

    box.style.left = `${vx}px`;
    box.style.top = `${vy}px`;
    box.style.width = `${Math.max(12, vw)}px`;
    box.style.height = `${Math.max(10, vh)}px`;
  }, [cards, viewport, viewportSize, visible]);

  if (!visible) return null;

  return (
    <div className="pointer-events-none absolute bottom-4 left-4 z-30 hidden md:block">
      <Card elevation="med" padding={0}>
        <div className="relative h-[100px] w-[164px] overflow-hidden rounded-lg">
          <canvas ref={canvasRef} className="block h-full w-full" />
          <div
            ref={boxRef}
            className="pointer-events-none absolute rounded-xs border-[1.5px] border-accent bg-accent/10"
          />
        </div>
      </Card>
    </div>
  );
}
