import React, { useMemo } from 'react';
import {
  Award,
  CheckCircle2,
  Compass,
  Flag,
  Lock,
  PlayCircle,
  RotateCcw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  LEARNING_STATUS_LABELS,
  NODE_TYPE_LABELS,
  formatMinutesLabel,
} from '../lib/subjectAssets.ts';
import type {
  LearningPathGraphDTO,
  LearningPathNodeDTO,
  LearningStatus,
  UnitWithLessonsDTO,
} from '../shared/types.ts';

interface LearningPathMapProps {
  graph: LearningPathGraphDTO;
  units: UnitWithLessonsDTO[];
  accentColor: string;
  selectedNodeId?: string | null;
  onSelectNode: (node: LearningPathNodeDTO) => void;
}

interface PositionedNode {
  node: LearningPathNodeDTO;
  xPercent: number;
  rowIndex: number;
}

function getStatusStyles(status: LearningStatus) {
  switch (status) {
    case 'MASTERED':
      return {
        ring: 'border-cyan-500 bg-cyan-50 text-cyan-900 dark:border-cyan-400 dark:bg-cyan-950/70 dark:text-cyan-100',
        label: 'text-cyan-700 dark:text-cyan-300',
        Icon: Award,
      };
    case 'COMPLETED':
      return {
        ring: 'border-emerald-500 bg-emerald-50 text-emerald-900 dark:border-emerald-400 dark:bg-emerald-950/70 dark:text-emerald-100',
        label: 'text-emerald-700 dark:text-emerald-300',
        Icon: CheckCircle2,
      };
    case 'IN_PROGRESS':
      return {
        ring: 'border-amber-500 bg-amber-50 text-amber-900 dark:border-amber-400 dark:bg-amber-950/70 dark:text-amber-100',
        label: 'text-amber-700 dark:text-amber-300',
        Icon: PlayCircle,
      };
    case 'REVIEW_REQUIRED':
      return {
        ring: 'border-rose-500 bg-rose-50 text-rose-900 dark:border-rose-400 dark:bg-rose-950/70 dark:text-rose-100',
        label: 'text-rose-700 dark:text-rose-300',
        Icon: RotateCcw,
      };
    case 'AVAILABLE':
      return {
        ring: 'border-sky-600 bg-white text-slate-900 shadow-sm dark:border-cyan-400 dark:bg-slate-900 dark:text-white',
        label: 'text-sky-700 dark:text-cyan-300',
        Icon: Compass,
      };
    case 'LOCKED':
    default:
      return {
        ring: 'border-slate-300 bg-slate-100 text-slate-500 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-400',
        label: 'text-slate-500 dark:text-slate-400',
        Icon: Lock,
      };
  }
}

export function LearningPathMap({
  graph,
  units,
  accentColor,
  selectedNodeId,
  onSelectNode,
}: LearningPathMapProps) {
  const unitSections = useMemo(() => {
    const unitById = new Map(units.map((u) => [u.id, u]));
    const nodesByUnit = new Map<string, LearningPathNodeDTO[]>();

    for (const node of graph.nodes) {
      const key = node.unitId ?? '__unassigned__';
      const list = nodesByUnit.get(key) ?? [];
      list.push(node);
      nodesByUnit.set(key, list);
    }

    const orderedUnitKeys: string[] = [];
    for (const u of units) {
      if (nodesByUnit.has(u.id)) orderedUnitKeys.push(u.id);
    }
    if (nodesByUnit.has('__unassigned__')) {
      orderedUnitKeys.push('__unassigned__');
    }

    return orderedUnitKeys.map((unitKey, unitIdx) => {
      const unit = unitById.get(unitKey);
      const rawUnitNodes = nodesByUnit.get(unitKey) ?? [];

      // Group nodes by tierIndex into visual rows so CORE winds while BRANCH_LEFT / BRANCH_RIGHT sit in side lanes
      const tiersMap = new Map<number, LearningPathNodeDTO[]>();
      for (const n of rawUnitNodes) {
        const list = tiersMap.get(n.tierIndex) ?? [];
        list.push(n);
        tiersMap.set(n.tierIndex, list);
      }

      const sortedTiers = Array.from(tiersMap.entries()).sort((a, b) => a[0] - b[0]);
      const positionedNodes: PositionedNode[] = [];

      sortedTiers.forEach(([, tierNodes], rowIdx) => {
        const coreWaveOffsets = [50, 61, 50, 39];
        const baseCoreX = coreWaveOffsets[rowIdx % coreWaveOffsets.length];

        for (const node of tierNodes) {
          let xPercent = baseCoreX;
          if (node.lane === 'BRANCH_LEFT') {
            xPercent = 20;
          } else if (node.lane === 'BRANCH_RIGHT') {
            xPercent = 80;
          }
          positionedNodes.push({
            node,
            xPercent,
            rowIndex: rowIdx,
          });
        }
      });

      const lessonNodes = rawUnitNodes.filter((n) => n.lessonId !== null);
      const completedCount = lessonNodes.filter(
        (n) => n.learningStatus === 'COMPLETED' || n.learningStatus === 'MASTERED',
      ).length;

      return {
        unitKey,
        unitNumber: unitIdx + 1,
        title: unit?.title ?? 'Lộ trình học tập',
        description: unit?.description ?? '',
        estimatedMinutes: unit?.estimatedMinutes ?? 0,
        completedCount,
        totalLessonCount: lessonNodes.length,
        rowCount: sortedTiers.length,
        positionedNodes,
      };
    });
  }, [graph.nodes, units]);

  const rowHeight = 132;
  const topPad = 48;

  return (
    <div className="space-y-8" data-testid="learning-path-map-view">
      {/* Legend */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <span className="inline-flex items-center gap-1.5 font-medium text-sky-700 dark:text-cyan-300">
            <Compass className="h-3.5 w-3.5" />
            Sẵn sàng
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium text-amber-700 dark:text-amber-300">
            <PlayCircle className="h-3.5 w-3.5" />
            Đang học
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Hoàn thành
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium text-cyan-700 dark:text-cyan-300">
            <Award className="h-3.5 w-3.5" />
            Thành thạo
          </span>
          <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
            <Lock className="h-3.5 w-3.5" />
            Đang khóa
          </span>
        </div>
        <div className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
          {graph.edges.length} liên kết DAG · {graph.progressSummary.completionPercent}% lộ trình
        </div>
      </div>

      {/* Unit Banners & Winding Node Graph */}
      <div className="space-y-8">
        {unitSections.map((section) => {
          const posByNodeId = new Map(section.positionedNodes.map((p) => [p.node.id, p]));
          const canvasHeight = Math.max(180, section.rowCount * rowHeight + topPad);

          // Edges whose source and target are both inside this unit block
          const unitEdges = graph.edges.filter(
            (e) => posByNodeId.has(e.sourceNodeId) && posByNodeId.has(e.targetNodeId),
          );

          return (
            <section
              key={section.unitKey}
              className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
            >
              {/* Unit Banner */}
              <div
                className="flex flex-col gap-2 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800"
                style={{
                  backgroundImage: `linear-gradient(135deg, ${accentColor}12, transparent 60%)`,
                }}
              >
                <div className="space-y-1">
                  <p className="font-mono tabular-nums text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Chặng {section.unitNumber} · {section.totalLessonCount} bài học
                    {section.estimatedMinutes > 0
                      ? ` · ${formatMinutesLabel(section.estimatedMinutes)}`
                      : ''}
                  </p>
                  <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                    {section.title}
                  </h3>
                  {section.description && (
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      {section.description}
                    </p>
                  )}
                </div>
                <div className="font-mono tabular-nums text-xs font-semibold text-slate-700 dark:text-slate-200 shrink-0">
                  {section.completedCount}/{section.totalLessonCount} hoàn thành
                </div>
              </div>

              {/* Desktop / Tablet Winding SVG Path */}
              <div
                className="relative hidden sm:block w-full bg-slate-50/50 dark:bg-slate-950/40"
                style={{ height: `${canvasHeight}px` }}
              >
                {/* SVG Connector Layer */}
                <svg
                  className="pointer-events-none absolute inset-0 h-full w-full"
                  viewBox={`0 0 1000 ${canvasHeight}`}
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  {unitEdges.map((edge) => {
                    const src = posByNodeId.get(edge.sourceNodeId)!;
                    const tgt = posByNodeId.get(edge.targetNodeId)!;
                    const x1 = (src.xPercent / 100) * 1000;
                    const y1 = topPad + src.rowIndex * rowHeight + 28;
                    const x2 = (tgt.xPercent / 100) * 1000;
                    const y2 = topPad + tgt.rowIndex * rowHeight + 28;
                    const midY = (y1 + y2) / 2;

                    const isSrcDone =
                      src.node.learningStatus === 'COMPLETED' ||
                      src.node.learningStatus === 'MASTERED';
                    const isBranch = edge.edgeType === 'BRANCH' || edge.edgeType === 'REVIEW_LINK';

                    return (
                      <path
                        key={edge.id}
                        d={`M ${x1} ${y1} C ${x1} ${midY}, ${x2} ${midY}, ${x2} ${y2}`}
                        fill="none"
                        stroke={isSrcDone ? accentColor : 'currentColor'}
                        className={
                          isSrcDone ? '' : 'text-slate-300 dark:text-slate-700'
                        }
                        strokeWidth={isBranch ? 2.5 : 3.5}
                        strokeDasharray={isBranch ? '7 6' : undefined}
                        strokeLinecap="round"
                      />
                    );
                  })}
                </svg>

                {/* Interactive Lesson & Checkpoint Nodes */}
                {section.positionedNodes.map(({ node, xPercent, rowIndex }) => {
                  const styles = getStatusStyles(node.learningStatus);
                  const isCheckpoint =
                    node.nodeType === 'CHECKPOINT' || node.nodeType === 'CHAPTER_ASSESSMENT';
                  const isRecommended = graph.nextRecommendedNodeId === node.id;
                  const isSelected = selectedNodeId === node.id;
                  const topPx = topPad + rowIndex * rowHeight;

                  const NodeIcon = isCheckpoint
                    ? node.nodeType === 'CHAPTER_ASSESSMENT'
                      ? ShieldCheck
                      : Flag
                    : node.nodeType === 'ADVANCED_BRANCH'
                      ? Sparkles
                      : styles.Icon;

                  return (
                    <div
                      key={node.id}
                      style={{
                        left: `${xPercent}%`,
                        top: `${topPx}px`,
                        transform: 'translateX(-50%)',
                      }}
                      className="absolute z-10 flex w-48 flex-col items-center text-center"
                    >
                      <button
                        type="button"
                        onClick={() => onSelectNode(node)}
                        aria-label={`${node.title} (${LEARNING_STATUS_LABELS[node.learningStatus]})`}
                        className={`group relative flex h-14 w-14 items-center justify-center border-2 transition-transform duration-150 hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 cursor-pointer ${
                          isCheckpoint ? 'rounded-2xl' : 'rounded-full'
                        } ${styles.ring} ${
                          isSelected ? 'ring-4 ring-sky-500/30 dark:ring-cyan-400/30' : ''
                        }`}
                        style={
                          isRecommended && !node.isLocked
                            ? { boxShadow: `0 0 0 4px ${accentColor}26` }
                            : undefined
                        }
                      >
                        <NodeIcon className="h-6 w-6" />
                      </button>

                      <div className="mt-2 space-y-0.5 px-1">
                        <p className="line-clamp-2 text-xs font-semibold leading-snug text-slate-900 dark:text-slate-100">
                          {node.title}
                        </p>
                        <p className={`text-[11px] font-medium ${styles.label}`}>
                          {node.lane !== 'CORE' ? `${NODE_TYPE_LABELS[node.nodeType]} · ` : ''}
                          {LEARNING_STATUS_LABELS[node.learningStatus]}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Mobile Compact Vertical Path */}
              <div className="divide-y divide-slate-100 sm:hidden dark:divide-slate-800">
                {section.positionedNodes.map(({ node }) => {
                  const styles = getStatusStyles(node.learningStatus);
                  const isCheckpoint =
                    node.nodeType === 'CHECKPOINT' || node.nodeType === 'CHAPTER_ASSESSMENT';
                  const NodeIcon = isCheckpoint
                    ? node.nodeType === 'CHAPTER_ASSESSMENT'
                      ? ShieldCheck
                      : Flag
                    : styles.Icon;

                  return (
                    <button
                      key={node.id}
                      type="button"
                      onClick={() => onSelectNode(node)}
                      className="flex min-h-14 w-full items-center gap-3.5 px-4 py-3 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                    >
                      <span
                        className={`flex h-11 w-11 shrink-0 items-center justify-center border-2 ${
                          isCheckpoint ? 'rounded-xl' : 'rounded-full'
                        } ${styles.ring}`}
                      >
                        <NodeIcon className="h-5 w-5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {node.title}
                        </p>
                        <p className={`text-xs ${styles.label}`}>
                          {NODE_TYPE_LABELS[node.nodeType]} · {LEARNING_STATUS_LABELS[node.learningStatus]}
                          {node.lessonId ? ` · ${node.estimatedMinutes} phút` : ''}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
