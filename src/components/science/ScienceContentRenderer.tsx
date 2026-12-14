import React from 'react';
import katex from 'katex';
import type { ScienceBlock, ScienceDiagramSpec } from '../../shared/types.ts';

function SafeKatexMath({ latex, display }: { latex: string; display?: boolean }) {
  const html = katex.renderToString(latex, {
    displayMode: Boolean(display),
    throwOnError: false,
    strict: false,
    trust: false,
    output: 'html',
  });

  if (display) {
    return (
      <div
        className="my-2 overflow-x-auto rounded-lg border border-slate-200 bg-slate-50/80 px-4 py-3 text-slate-900 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-100"
        // Safe: katex.renderToString uses trust: false (no raw URLs/macros/HTML)
        dangerouslySetInnerHTML={{ __html: html }}
      />
    );
  }
  return (
    <span
      className="inline-block align-middle text-slate-900 dark:text-slate-100"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

function SafeChemistryText({ expression, display }: { expression: string; display?: boolean }) {
  // Convert clean plain chemical formula/equation syntax into KaTeX mathrm safely (no HTML injection)
  const latexReady = expression
    .replace(/->/g, '\\rightarrow ')
    .replace(/<->|<=>/g, '\\rightleftharpoons ');
  const html = katex.renderToString(`\\mathrm{${latexReady}}`, {
    displayMode: Boolean(display),
    throwOnError: false,
    strict: false,
    trust: false,
    output: 'html',
  });

  if (display) {
    return (
      <div
        className="my-2 overflow-x-auto rounded-lg border border-cyan-200/80 bg-cyan-50/50 px-4 py-3 font-medium text-slate-900 dark:border-cyan-900/60 dark:bg-cyan-950/30 dark:text-cyan-100"
        dangerouslySetInnerHTML={{ __html: html }}
      />
    );
  }
  return (
    <span
      className="inline-block align-middle font-medium text-cyan-950 dark:text-cyan-200"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

interface ScienceDiagramCanvasProps {
  diagram: ScienceDiagramSpec;
  selectedHotspotIds?: string[];
  hotspotLabels?: Record<string, string>;
  onSelectHotspot?: (hotspotId: string) => void;
  selectedCoordinate?: { x: number; y: number } | null;
  onSelectCoordinate?: (coord: { x: number; y: number }) => void;
  interactive?: boolean;
}

export function ScienceDiagramCanvas({
  diagram,
  selectedHotspotIds = [],
  hotspotLabels,
  onSelectHotspot,
  selectedCoordinate,
  onSelectCoordinate,
  interactive = false,
}: ScienceDiagramCanvasProps) {
  const selectedSet = new Set(selectedHotspotIds);

  if (diagram.kind === 'COORDINATE_GRAPH') {
    const [xMin, xMax] = diagram.xRange ?? [0, 10];
    const [yMin, yMax] = diagram.yRange ?? [0, 10];
    const xSpan = xMax - xMin || 1;
    const ySpan = yMax - yMin || 1;

    const padLeft = 48;
    const padRight = 20;
    const padTop = 20;
    const padBottom = 38;
    const width = 420;
    const height = 270;
    const plotW = width - padLeft - padRight;
    const plotH = height - padTop - padBottom;

    const toSvgX = (x: number) => padLeft + ((x - xMin) / xSpan) * plotW;
    const toSvgY = (y: number) => padTop + plotH - ((y - yMin) / ySpan) * plotH;

    const xTicks = 5;
    const yTicks = 5;

    const handleGraphClick = (e: React.MouseEvent<SVGSVGElement>) => {
      if (!interactive || !onSelectCoordinate) return;
      const rect = e.currentTarget.getBoundingClientRect();
      const relX = ((e.clientX - rect.left) / rect.width) * width;
      const relY = ((e.clientY - rect.top) / rect.height) * height;
      const clampedX = Math.max(padLeft, Math.min(padLeft + plotW, relX));
      const clampedY = Math.max(padTop, Math.min(padTop + plotH, relY));
      const dataX = Number((xMin + ((clampedX - padLeft) / plotW) * xSpan).toFixed(2));
      const dataY = Number((yMin + ((padTop + plotH - clampedY) / plotH) * ySpan).toFixed(2));
      onSelectCoordinate({ x: dataX, y: dataY });
    };

    return (
      <figure className="my-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <figcaption className="text-xs font-semibold text-slate-800 dark:text-slate-200">
            {diagram.title}
          </figcaption>
          {diagram.series && diagram.series.length > 0 && (
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600 dark:text-slate-400">
              {diagram.series.map((s) => (
                <span key={s.id} className="inline-flex items-center gap-1.5">
                  <span
                    className="inline-block h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: s.color }}
                  />
                  {s.label}
                </span>
              ))}
            </div>
          )}
        </div>

        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={diagram.title}
          onClick={handleGraphClick}
          className={`w-full max-w-xl rounded-lg border border-slate-100 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-900/50 ${
            interactive && onSelectCoordinate ? 'cursor-crosshair' : ''
          }`}
        >
          {/* Grid lines */}
          {Array.from({ length: xTicks + 1 }).map((_, idx) => {
            const val = xMin + (idx / xTicks) * xSpan;
            const sx = toSvgX(val);
            return (
              <g key={`xt-${idx}`}>
                <line
                  x1={sx}
                  y1={padTop}
                  x2={sx}
                  y2={padTop + plotH}
                  stroke="#cbd5e1"
                  strokeOpacity={0.5}
                  strokeDasharray="3 3"
                />
                <text
                  x={sx}
                  y={padTop + plotH + 15}
                  textAnchor="middle"
                  fontSize="10"
                  fill="#64748b"
                >
                  {Number(val.toFixed(2))}
                </text>
              </g>
            );
          })}

          {Array.from({ length: yTicks + 1 }).map((_, idx) => {
            const val = yMin + (idx / yTicks) * ySpan;
            const sy = toSvgY(val);
            return (
              <g key={`yt-${idx}`}>
                <line
                  x1={padLeft}
                  y1={sy}
                  x2={padLeft + plotW}
                  y2={sy}
                  stroke="#cbd5e1"
                  strokeOpacity={0.5}
                  strokeDasharray="3 3"
                />
                <text
                  x={padLeft - 6}
                  y={sy + 3}
                  textAnchor="end"
                  fontSize="10"
                  fill="#64748b"
                >
                  {Number(val.toFixed(2))}
                </text>
              </g>
            );
          })}

          {/* Axes at 0 if inside range, otherwise borders */}
          <line
            x1={padLeft}
            y1={yMin <= 0 && yMax >= 0 ? toSvgY(0) : padTop + plotH}
            x2={padLeft + plotW}
            y2={yMin <= 0 && yMax >= 0 ? toSvgY(0) : padTop + plotH}
            stroke="#475569"
            strokeWidth={1.5}
          />
          <line
            x1={xMin <= 0 && xMax >= 0 ? toSvgX(0) : padLeft}
            y1={padTop}
            x2={xMin <= 0 && xMax >= 0 ? toSvgX(0) : padLeft}
            y2={padTop + plotH}
            stroke="#475569"
            strokeWidth={1.5}
          />

          {/* Axis Labels */}
          {diagram.xLabel && (
            <text
              x={padLeft + plotW / 2}
              y={height - 5}
              textAnchor="middle"
              fontSize="11"
              fontWeight="600"
              fill="#334155"
            >
              {diagram.xLabel}
            </text>
          )}
          {diagram.yLabel && (
            <text
              x={14}
              y={padTop + plotH / 2}
              textAnchor="middle"
              fontSize="11"
              fontWeight="600"
              fill="#334155"
              transform={`rotate(-90 14 ${padTop + plotH / 2})`}
            >
              {diagram.yLabel}
            </text>
          )}

          {/* Data Series */}
          {(diagram.series ?? []).map((s) => {
            const pts = s.points.map((p) => `${toSvgX(p.x)},${toSvgY(p.y)}`).join(' ');
            return (
              <g key={s.id}>
                <polyline
                  fill="none"
                  stroke={s.color}
                  strokeWidth={2.5}
                  strokeDasharray={s.dashed ? '6 4' : undefined}
                  points={pts}
                />
                {s.points.map((p, idx) => (
                  <circle
                    key={idx}
                    cx={toSvgX(p.x)}
                    cy={toSvgY(p.y)}
                    r={3.2}
                    fill={s.color}
                  />
                ))}
              </g>
            );
          })}

          {/* Selected Coordinate Pin */}
          {selectedCoordinate && (
            <g>
              <circle
                cx={toSvgX(selectedCoordinate.x)}
                cy={toSvgY(selectedCoordinate.y)}
                r={5.5}
                fill="#0284c7"
                stroke="#ffffff"
                strokeWidth={2}
              />
            </g>
          )}
        </svg>

        {diagram.caption && (
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{diagram.caption}</p>
        )}
      </figure>
    );
  }

  // General Scientific Schematic SVG (0..100 coordinate space)
  return (
    <figure className="my-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950">
      <figcaption className="mb-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
        {diagram.title}
      </figcaption>

      <div className="relative mx-auto max-w-lg overflow-hidden rounded-lg border border-slate-100 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-900/50">
        <svg viewBox="0 0 100 100" role="img" aria-label={diagram.title} className="h-64 w-full">
          <defs>
            <marker
              id="eduquest-arrow"
              markerWidth="6"
              markerHeight="6"
              refX="5"
              refY="3"
              orient="auto"
            >
              <path d="M0,0 L6,3 L0,6 Z" fill="currentColor" />
            </marker>
          </defs>

          {(diagram.elements ?? []).map((el, idx) => {
            const stroke = el.color ?? '#0f172a';
            const fill = el.fill ?? 'none';
            const dash = el.dashed ? '2 1.5' : undefined;

            switch (el.shape) {
              case 'circle':
                return (
                  <circle
                    key={idx}
                    cx={el.x1 ?? 50}
                    cy={el.y1 ?? 50}
                    r={el.r ?? 10}
                    stroke={stroke}
                    strokeWidth={1.2}
                    strokeDasharray={dash}
                    fill={fill}
                  />
                );
              case 'rect':
                return (
                  <rect
                    key={idx}
                    x={el.x1 ?? 0}
                    y={el.y1 ?? 0}
                    width={el.w ?? 10}
                    height={el.h ?? 10}
                    rx={1.5}
                    stroke={stroke}
                    strokeWidth={1.2}
                    strokeDasharray={dash}
                    fill={fill}
                  />
                );
              case 'line':
                return (
                  <line
                    key={idx}
                    x1={el.x1 ?? 0}
                    y1={el.y1 ?? 0}
                    x2={el.x2 ?? 100}
                    y2={el.y2 ?? 0}
                    stroke={stroke}
                    strokeWidth={1.4}
                    strokeDasharray={dash}
                  />
                );
              case 'arrow':
                return (
                  <g key={idx} style={{ color: stroke }}>
                    <line
                      x1={el.x1 ?? 50}
                      y1={el.y1 ?? 50}
                      x2={el.x2 ?? 50}
                      y2={el.y2 ?? 20}
                      stroke={stroke}
                      strokeWidth={1.8}
                      markerEnd="url(#eduquest-arrow)"
                    />
                    {el.label && (
                      <text
                        x={(el.x2 ?? 50) + 3}
                        y={(el.y2 ?? 20) + 1}
                        fontSize="4.2"
                        fontWeight="700"
                        fill={stroke}
                      >
                        {el.label}
                      </text>
                    )}
                  </g>
                );
              case 'polygon':
                return (
                  <polygon
                    key={idx}
                    points={el.points ?? ''}
                    stroke={stroke}
                    strokeWidth={1.2}
                    fill={fill}
                  />
                );
              case 'text':
                return (
                  <text
                    key={idx}
                    x={el.x1 ?? 50}
                    y={el.y1 ?? 50}
                    fontSize="4"
                    fontWeight="600"
                    fill={stroke}
                    textAnchor="middle"
                  >
                    {el.label ?? ''}
                  </text>
                );
            }
          })}

          {/* Interactive Hotspots */}
          {(diagram.hotspots ?? []).map((hs, idx) => {
            const isSelected = selectedSet.has(hs.id);
            const assignedLabel = hotspotLabels?.[hs.id];
            const radius = hs.radius ?? 6.5;
            return (
              <g
                key={hs.id}
                role={interactive ? 'button' : undefined}
                tabIndex={interactive ? 0 : undefined}
                aria-label={hs.label}
                aria-pressed={interactive ? isSelected : undefined}
                onClick={() => interactive && onSelectHotspot?.(hs.id)}
                onKeyDown={(e) => {
                  if (interactive && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    onSelectHotspot?.(hs.id);
                  }
                }}
                className={interactive ? 'cursor-pointer focus:outline-none' : undefined}
              >
                <circle
                  cx={hs.x}
                  cy={hs.y}
                  r={radius}
                  fill={isSelected ? '#0284c7' : assignedLabel ? '#059669' : '#ffffff'}
                  fillOpacity={isSelected || assignedLabel ? 0.92 : 0.85}
                  stroke={isSelected ? '#0369a1' : assignedLabel ? '#047857' : '#0f172a'}
                  strokeWidth={1.4}
                />
                <text
                  x={hs.x}
                  y={hs.y + 1.4}
                  textAnchor="middle"
                  fontSize="4"
                  fontWeight="700"
                  fill={isSelected || assignedLabel ? '#ffffff' : '#0f172a'}
                >
                  {idx + 1}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {diagram.caption && (
        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{diagram.caption}</p>
      )}
    </figure>
  );
}

interface ScienceContentRendererProps {
  blocks: ScienceBlock[];
  className?: string;
}

export function ScienceContentRenderer({ blocks, className = '' }: ScienceContentRendererProps) {
  if (!blocks || blocks.length === 0) return null;

  return (
    <div className={`space-y-2 text-sm leading-relaxed text-slate-800 dark:text-slate-200 ${className}`}>
      {blocks.map((block, idx) => {
        switch (block.type) {
          case 'text':
            return (
              <span key={idx} className="mr-1.5 inline">
                {block.text}
              </span>
            );
          case 'math':
            return <SafeKatexMath key={idx} latex={block.latex} display={block.display} />;
          case 'chemistry':
            return (
              <SafeChemistryText
                key={idx}
                expression={block.expression}
                display={block.display}
              />
            );
          case 'quantity':
            return (
              <span
                key={idx}
                className="mx-1 inline-flex items-baseline gap-1 rounded-md border border-slate-200 bg-slate-100/80 px-2 py-0.5 font-mono text-xs font-semibold tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                {block.symbol ? <span>{block.symbol} =</span> : null}
                <span>{block.value}</span>
                <span className="text-sky-700 dark:text-cyan-300">{block.unit}</span>
              </span>
            );
          case 'diagram':
            return <ScienceDiagramCanvas key={idx} diagram={block.diagram} />;
        }
      })}
    </div>
  );
}
