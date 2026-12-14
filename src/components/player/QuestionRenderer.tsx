import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  GripVertical,
  RotateCcw,
} from 'lucide-react';
import { QUESTION_DIFFICULTY_LABELS, QUESTION_TYPE_REGISTRY } from '../../shared/questionRegistry.ts';
import type {
  QuestionDTO,
  StudentAnswerPayload,
} from '../../shared/types.ts';
import {
  ScienceContentRenderer,
  ScienceDiagramCanvas,
} from '../science/ScienceContentRenderer.tsx';
import { Input } from '../ui/input.tsx';

interface QuestionRendererProps {
  question: QuestionDTO;
  value: StudentAnswerPayload | null;
  onChange: (next: StudentAnswerPayload) => void;
  disabled?: boolean;
  questionNumber: number;
  totalQuestions: number;
}

export function QuestionRenderer({
  question,
  value,
  onChange,
  disabled = false,
  questionNumber,
  totalQuestions,
}: QuestionRendererProps) {
  const [selectedDragItemId, setSelectedDragItemId] = useState<string | null>(null);
  const meta = QUESTION_TYPE_REGISTRY[question.questionType];
  const content = question.content;

  const renderInteractiveInput = () => {
    switch (question.questionType) {
      case 'MULTIPLE_CHOICE': {
        const selectedId =
          value?.type === 'MULTIPLE_CHOICE' ? value.selectedOptionId : '';
        return (
          <div role="radiogroup" aria-label="Các phương án lựa chọn" className="space-y-2.5">
            {(content.options ?? []).map((opt) => {
              const checked = selectedId === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={checked}
                  disabled={disabled}
                  onClick={() =>
                    onChange({ type: 'MULTIPLE_CHOICE', selectedOptionId: opt.id })
                  }
                  className={`flex min-h-12 w-full items-start gap-3.5 rounded-xl border px-4 py-3 text-left transition-colors cursor-pointer disabled:cursor-not-allowed ${
                    checked
                      ? 'border-sky-600 bg-sky-50 text-slate-950 dark:border-cyan-400 dark:bg-cyan-950/40 dark:text-white'
                      : 'border-slate-200 bg-white text-slate-800 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800/70'
                  }`}
                >
                  <span
                    className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border font-mono text-xs font-bold ${
                      checked
                        ? 'border-sky-600 bg-sky-600 text-white dark:border-cyan-400 dark:bg-cyan-400 dark:text-slate-950'
                        : 'border-slate-300 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {opt.key}
                  </span>
                  <div className="flex-1 pt-0.5 text-sm">
                    {opt.blocks && opt.blocks.length > 0 ? (
                      <ScienceContentRenderer blocks={opt.blocks} />
                    ) : (
                      <span>{opt.text}</span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        );
      }

      case 'MULTIPLE_SELECT': {
        const selectedIds = new Set(
          value?.type === 'MULTIPLE_SELECT' ? value.selectedOptionIds : [],
        );
        const toggle = (optId: string) => {
          const next = new Set(selectedIds);
          if (next.has(optId)) next.delete(optId);
          else next.add(optId);
          onChange({ type: 'MULTIPLE_SELECT', selectedOptionIds: Array.from(next) });
        };
        return (
          <div className="space-y-2.5">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Chọn tất cả các phương án đúng (có thể chọn nhiều đáp án).
            </p>
            {(content.options ?? []).map((opt) => {
              const checked = selectedIds.has(opt.id);
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="checkbox"
                  aria-checked={checked}
                  disabled={disabled}
                  onClick={() => toggle(opt.id)}
                  className={`flex min-h-12 w-full items-start gap-3.5 rounded-xl border px-4 py-3 text-left transition-colors cursor-pointer disabled:cursor-not-allowed ${
                    checked
                      ? 'border-sky-600 bg-sky-50 text-slate-950 dark:border-cyan-400 dark:bg-cyan-950/40 dark:text-white'
                      : 'border-slate-200 bg-white text-slate-800 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800/70'
                  }`}
                >
                  <span
                    className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border ${
                      checked
                        ? 'border-sky-600 bg-sky-600 text-white dark:border-cyan-400 dark:bg-cyan-400 dark:text-slate-950'
                        : 'border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-950'
                    }`}
                  >
                    {checked && <Check className="h-4 w-4" />}
                  </span>
                  <div className="flex-1 text-sm">
                    <span className="mr-2 font-mono text-xs font-bold text-slate-500">
                      {opt.key}.
                    </span>
                    {opt.blocks && opt.blocks.length > 0 ? (
                      <ScienceContentRenderer blocks={opt.blocks} className="inline" />
                    ) : (
                      <span>{opt.text}</span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        );
      }

      case 'FILL_IN_THE_BLANK': {
        const count = content.blanksCount ?? content.blankPlaceholders?.length ?? 1;
        const blanks =
          value?.type === 'FILL_IN_THE_BLANK'
            ? [...value.blanks]
            : Array.from({ length: count }, () => '');
        while (blanks.length < count) blanks.push('');

        return (
          <div className="space-y-3">
            {Array.from({ length: count }).map((_, idx) => (
              <div key={idx} className="space-y-1.5">
                <label
                  htmlFor={`blank-${question.id}-${idx}`}
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Ô trống #{idx + 1}
                  {content.blankPlaceholders?.[idx]
                    ? ` · ${content.blankPlaceholders[idx]}`
                    : ''}
                </label>
                <Input
                  id={`blank-${question.id}-${idx}`}
                  disabled={disabled}
                  value={blanks[idx] ?? ''}
                  placeholder={content.blankPlaceholders?.[idx] ?? 'Nhập đáp án...'}
                  onChange={(e) => {
                    const next = [...blanks];
                    next[idx] = e.target.value;
                    onChange({ type: 'FILL_IN_THE_BLANK', blanks: next });
                  }}
                />
              </div>
            ))}
          </div>
        );
      }

      case 'MATCHING_PAIRS': {
        const leftItems = content.leftItems ?? [];
        const rightItems = content.rightItems ?? [];
        const pairs = value?.type === 'MATCHING_PAIRS' ? { ...value.pairs } : {};

        return (
          <div className="space-y-3">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Chọn nội dung tương ứng ở cột phải cho từng khái niệm bên trái.
            </p>
            <div className="space-y-3">
              {leftItems.map((left) => (
                <div
                  key={left.id}
                  className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 sm:grid-cols-2 sm:items-center dark:border-slate-800 dark:bg-slate-900/50"
                >
                  <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    {left.text}
                  </div>
                  <select
                    aria-label={`Ghép cặp cho ${left.text}`}
                    disabled={disabled}
                    value={pairs[left.id] ?? ''}
                    onChange={(e) => {
                      const next = { ...pairs };
                      if (e.target.value) next[left.id] = e.target.value;
                      else delete next[left.id];
                      onChange({ type: 'MATCHING_PAIRS', pairs: next });
                    }}
                    className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <option value="">-- Chọn mục tương ứng --</option>
                    {rightItems.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.text}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          </div>
        );
      }

      case 'ORDERING': {
        const items = content.orderItems ?? [];
        const itemById = new Map(items.map((it) => [it.id, it]));
        const currentOrder =
          value?.type === 'ORDERING' && value.orderedIds.length === items.length
            ? value.orderedIds
            : items.map((it) => it.id);

        const moveItem = (idx: number, delta: -1 | 1) => {
          const targetIdx = idx + delta;
          if (targetIdx < 0 || targetIdx >= currentOrder.length) return;
          const next = [...currentOrder];
          const [moved] = next.splice(idx, 1);
          next.splice(targetIdx, 0, moved);
          onChange({ type: 'ORDERING', orderedIds: next });
        };

        return (
          <div className="space-y-2.5">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Dùng nút mũi tên lên/xuống để sắp xếp các bước theo đúng trình tự từ trên xuống dưới.
            </p>
            {currentOrder.map((id, idx) => {
              const item = itemById.get(id);
              if (!item) return null;
              return (
                <div
                  key={id}
                  className="flex min-h-12 items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-2.5 dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="flex items-center gap-3">
                    <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-slate-100 font-mono text-xs font-bold tabular-nums text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                      {idx + 1}
                    </span>
                    <span className="text-sm text-slate-900 dark:text-slate-100">{item.text}</span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      aria-label={`Di chuyển mục ${idx + 1} lên`}
                      disabled={disabled || idx === 0}
                      onClick={() => moveItem(idx, -1)}
                      className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 disabled:opacity-35 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <ArrowUp className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Di chuyển mục ${idx + 1} xuống`}
                      disabled={disabled || idx === currentOrder.length - 1}
                      onClick={() => moveItem(idx, 1)}
                      className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 disabled:opacity-35 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <ArrowDown className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        );
      }

      case 'DRAG_AND_DROP': {
        const dragItems = content.dragItems ?? [];
        const dropZones = content.dropZones ?? [];
        const placements = value?.type === 'DRAG_AND_DROP' ? { ...value.placements } : {};
        const unplaced = dragItems.filter((d) => !placements[d.id]);

        const assignToZone = (itemId: string, zoneId: string) => {
          onChange({
            type: 'DRAG_AND_DROP',
            placements: { ...placements, [itemId]: zoneId },
          });
          setSelectedDragItemId(null);
        };

        const unassignItem = (itemId: string) => {
          const next = { ...placements };
          delete next[itemId];
          onChange({ type: 'DRAG_AND_DROP', placements: next });
        };

        return (
          <div className="space-y-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Kéo thả thẻ hoặc nhấn chọn thẻ rồi nhấn vào vùng phân loại để đặt thẻ.
            </p>

            {/* Available Items Pool */}
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/80 p-3.5 dark:border-slate-700 dark:bg-slate-900/50">
              <p className="mb-2 text-xs font-semibold text-slate-600 dark:text-slate-400">
                Thẻ cần phân loại ({unplaced.length})
              </p>
              <div className="flex flex-wrap gap-2">
                {unplaced.length === 0 ? (
                  <span className="text-xs text-slate-500">Đã phân loại hết các thẻ.</span>
                ) : (
                  unplaced.map((item) => {
                    const isPicked = selectedDragItemId === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        draggable={!disabled}
                        disabled={disabled}
                        onDragStart={(e) => {
                          e.dataTransfer.setData('text/plain', item.id);
                          setSelectedDragItemId(item.id);
                        }}
                        onClick={() =>
                          setSelectedDragItemId((prev) => (prev === item.id ? null : item.id))
                        }
                        className={`inline-flex min-h-11 items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer ${
                          isPicked
                            ? 'border-sky-600 bg-sky-600 text-white dark:border-cyan-400 dark:bg-cyan-400 dark:text-slate-950'
                            : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200'
                        }`}
                      >
                        <GripVertical className="h-3.5 w-3.5 opacity-60" />
                        <span>{item.text}</span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* Drop Zones */}
            <div className="grid gap-3 sm:grid-cols-2">
              {dropZones.map((zone) => {
                const itemsInZone = dragItems.filter((d) => placements[d.id] === zone.id);
                return (
                  <div
                    key={zone.id}
                    onDragOver={(e) => {
                      if (!disabled) e.preventDefault();
                    }}
                    onDrop={(e) => {
                      if (disabled) return;
                      e.preventDefault();
                      const droppedId = e.dataTransfer.getData('text/plain') || selectedDragItemId;
                      if (droppedId) assignToZone(droppedId, zone.id);
                    }}
                    onClick={() => {
                      if (!disabled && selectedDragItemId) {
                        assignToZone(selectedDragItemId, zone.id);
                      }
                    }}
                    className={`rounded-xl border p-4 transition-colors ${
                      selectedDragItemId
                        ? 'border-sky-400 bg-sky-50/40 cursor-pointer dark:border-cyan-500/70 dark:bg-cyan-950/20'
                        : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
                    }`}
                  >
                    <p className="text-xs font-bold text-slate-900 dark:text-white">{zone.title}</p>
                    {zone.description && (
                      <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        {zone.description}
                      </p>
                    )}
                    <div className="mt-3 flex flex-wrap gap-2">
                      {itemsInZone.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          disabled={disabled}
                          onClick={(e) => {
                            e.stopPropagation();
                            unassignItem(item.id);
                          }}
                          title="Nhấn để bỏ khỏi vùng này"
                          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 text-xs font-medium text-sky-900 hover:bg-rose-50 hover:text-rose-800 dark:border-cyan-800 dark:bg-cyan-950/50 dark:text-cyan-100 cursor-pointer"
                        >
                          <span>{item.text}</span>
                          {!disabled && <RotateCcw className="h-3 w-3 opacity-70" />}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      }

      case 'NUMERICAL_CALCULATION': {
        const rawValue = value?.type === 'NUMERICAL_CALCULATION' ? value.rawValue : '';
        const unit =
          value?.type === 'NUMERICAL_CALCULATION'
            ? value.unit ?? content.unitOptions?.[0] ?? ''
            : content.unitOptions?.[0] ?? '';

        return (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5 sm:col-span-2">
                <label
                  htmlFor={`num-${question.id}`}
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Giá trị số (hỗ trợ số thập phân, phân số a/b hoặc dạng mũ e)
                </label>
                <Input
                  id={`num-${question.id}`}
                  disabled={disabled}
                  className="font-mono tabular-nums"
                  value={rawValue}
                  placeholder="Ví dụ: 35.48 hoặc 3/4"
                  onChange={(e) =>
                    onChange({
                      type: 'NUMERICAL_CALCULATION',
                      rawValue: e.target.value,
                      unit: unit || undefined,
                    })
                  }
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor={`unit-${question.id}`}
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Đơn vị {content.expectedUnitHint ? `(gợi ý: ${content.expectedUnitHint})` : ''}
                </label>
                {content.unitOptions && content.unitOptions.length > 0 ? (
                  <select
                    id={`unit-${question.id}`}
                    disabled={disabled}
                    value={unit}
                    onChange={(e) =>
                      onChange({
                        type: 'NUMERICAL_CALCULATION',
                        rawValue,
                        unit: e.target.value || undefined,
                      })
                    }
                    className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm dark:border-slate-700 dark:bg-slate-950"
                  >
                    {content.unitOptions.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                ) : (
                  <Input
                    id={`unit-${question.id}`}
                    disabled={disabled}
                    className="font-mono"
                    value={unit}
                    placeholder={content.expectedUnitHint ?? 'Đơn vị'}
                    onChange={(e) =>
                      onChange({
                        type: 'NUMERICAL_CALCULATION',
                        rawValue,
                        unit: e.target.value || undefined,
                      })
                    }
                  />
                )}
              </div>
            </div>
          </div>
        );
      }

      case 'EQUATION_COMPLETION': {
        const expression = value?.type === 'EQUATION_COMPLETION' ? value.expression : '';
        const mode = content.equationMode ?? 'MATH';
        const quickSymbols =
          mode === 'CHEM'
            ? [' -> ', ' + ', '^+', '^-', '^2+', '^2-', '(', ')']
            : ['x', '^2', '*', '/', '+', '-', '(', ')', 'sqrt()'];

        return (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              {content.equationPrefix && (
                <span className="font-mono text-sm font-semibold text-slate-700 dark:text-slate-300">
                  {content.equationPrefix}
                </span>
              )}
              <Input
                aria-label="Nhập phương trình hoặc biểu thức"
                disabled={disabled}
                className="flex-1 font-mono"
                value={expression}
                placeholder={
                  mode === 'CHEM'
                    ? 'Ví dụ: Cu + 4HNO3 -> Cu(NO3)2 + 2NO2 + 2H2O'
                    : 'Ví dụ: 3*x^2 - 6*x'
                }
                onChange={(e) =>
                  onChange({ type: 'EQUATION_COMPLETION', expression: e.target.value })
                }
              />
              {content.equationSuffix && (
                <span className="font-mono text-sm font-semibold text-slate-700 dark:text-slate-300">
                  {content.equationSuffix}
                </span>
              )}
            </div>

            {!disabled && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-[11px] text-slate-500">Chèn nhanh:</span>
                {quickSymbols.map((sym) => (
                  <button
                    key={sym}
                    type="button"
                    onClick={() =>
                      onChange({
                        type: 'EQUATION_COMPLETION',
                        expression: `${expression}${sym}`,
                      })
                    }
                    className="min-h-8 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-xs text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
                  >
                    {sym.trim() || sym}
                  </button>
                ))}
              </div>
            )}
          </div>
        );
      }

      case 'IMAGE_BASED': {
        const selectedIds =
          value?.type === 'IMAGE_BASED' ? value.selectedRegionIds : [];
        const selectedSet = new Set(selectedIds);
        const toggleRegion = (regionId: string) => {
          const next = new Set(selectedSet);
          if (next.has(regionId)) next.delete(regionId);
          else next.add(regionId);
          onChange({ type: 'IMAGE_BASED', selectedRegionIds: Array.from(next) });
        };

        return (
          <div className="space-y-3">
            {content.diagram && (
              <ScienceDiagramCanvas
                diagram={content.diagram}
                interactive={!disabled}
                selectedHotspotIds={selectedIds}
                onSelectHotspot={toggleRegion}
              />
            )}
            <div className="grid gap-2 sm:grid-cols-2">
              {(content.diagram?.hotspots ?? []).map((hs, idx) => {
                const active = selectedSet.has(hs.id);
                return (
                  <button
                    key={hs.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => toggleRegion(hs.id)}
                    className={`flex min-h-11 items-center gap-2.5 rounded-xl border px-3.5 py-2 text-left text-xs font-medium cursor-pointer ${
                      active
                        ? 'border-sky-600 bg-sky-50 text-sky-950 dark:border-cyan-400 dark:bg-cyan-950/40 dark:text-cyan-100'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200'
                    }`}
                  >
                    <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-900 font-mono text-[11px] font-bold text-white dark:bg-slate-100 dark:text-slate-900">
                      {idx + 1}
                    </span>
                    <span>{hs.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        );
      }

      case 'GRAPH_INTERPRETATION': {
        const mode = content.graphAnswerMode ?? 'CHOICE';
        const coord =
          value?.type === 'GRAPH_INTERPRETATION' ? value.coordinate ?? null : null;

        return (
          <div className="space-y-4">
            {content.diagram && (
              <ScienceDiagramCanvas
                diagram={content.diagram}
                interactive={!disabled && mode === 'COORDINATE'}
                selectedCoordinate={coord}
                onSelectCoordinate={(nextCoord) =>
                  onChange({ type: 'GRAPH_INTERPRETATION', coordinate: nextCoord })
                }
              />
            )}

            {mode === 'CHOICE' && (
              <div className="space-y-2">
                {(content.options ?? []).map((opt) => {
                  const selected =
                    value?.type === 'GRAPH_INTERPRETATION' &&
                    value.selectedOptionId === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={disabled}
                      onClick={() =>
                        onChange({
                          type: 'GRAPH_INTERPRETATION',
                          selectedOptionId: opt.id,
                        })
                      }
                      className={`flex min-h-12 w-full items-center gap-3 rounded-xl border px-4 py-2.5 text-left text-sm cursor-pointer ${
                        selected
                          ? 'border-sky-600 bg-sky-50 dark:border-cyan-400 dark:bg-cyan-950/40'
                          : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
                      }`}
                    >
                      <span className="font-mono text-xs font-bold">{opt.key}.</span>
                      <span>{opt.text}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {mode === 'NUMERICAL' && (
              <div className="space-y-1.5">
                <label
                  htmlFor={`graph-num-${question.id}`}
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Giá trị đọc được từ đồ thị{' '}
                  {content.expectedUnitHint ? `(${content.expectedUnitHint})` : ''}
                </label>
                <Input
                  id={`graph-num-${question.id}`}
                  disabled={disabled}
                  className="max-w-xs font-mono tabular-nums"
                  value={value?.type === 'GRAPH_INTERPRETATION' ? value.rawValue ?? '' : ''}
                  placeholder="Nhập giá trị số..."
                  onChange={(e) =>
                    onChange({ type: 'GRAPH_INTERPRETATION', rawValue: e.target.value })
                  }
                />
              </div>
            )}

            {mode === 'COORDINATE' && (
              <div className="space-y-2">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Nhấn trực tiếp lên đồ thị hoặc nhập tọa độ (x, y) bên dưới:
                </p>
                <div className="grid max-w-sm grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label
                      htmlFor={`coord-x-${question.id}`}
                      className="text-xs font-semibold text-slate-700 dark:text-slate-300"
                    >
                      Hoành độ x
                    </label>
                    <Input
                      id={`coord-x-${question.id}`}
                      type="number"
                      step="any"
                      disabled={disabled}
                      className="font-mono tabular-nums"
                      value={coord?.x ?? ''}
                      onChange={(e) =>
                        onChange({
                          type: 'GRAPH_INTERPRETATION',
                          coordinate: {
                            x: Number(e.target.value),
                            y: coord?.y ?? 0,
                          },
                        })
                      }
                    />
                  </div>
                  <div className="space-y-1">
                    <label
                      htmlFor={`coord-y-${question.id}`}
                      className="text-xs font-semibold text-slate-700 dark:text-slate-300"
                    >
                      Tung độ y
                    </label>
                    <Input
                      id={`coord-y-${question.id}`}
                      type="number"
                      step="any"
                      disabled={disabled}
                      className="font-mono tabular-nums"
                      value={coord?.y ?? ''}
                      onChange={(e) =>
                        onChange({
                          type: 'GRAPH_INTERPRETATION',
                          coordinate: {
                            x: coord?.x ?? 0,
                            y: Number(e.target.value),
                          },
                        })
                      }
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        );
      }

      case 'SCIENTIFIC_LABELING': {
        const hotspots = content.diagram?.hotspots ?? [];
        const labelChoices = content.labelChoices ?? [];
        const labels =
          value?.type === 'SCIENTIFIC_LABELING' ? { ...value.labels } : {};

        return (
          <div className="space-y-4">
            {content.diagram && (
              <ScienceDiagramCanvas
                diagram={content.diagram}
                hotspotLabels={labels}
              />
            )}

            <div className="space-y-2.5">
              {hotspots.map((hs, idx) => (
                <div
                  key={hs.id}
                  className="grid gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 sm:grid-cols-2 sm:items-center dark:border-slate-800 dark:bg-slate-900/50"
                >
                  <div className="flex items-center gap-2.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
                    <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-900 font-mono text-[11px] font-bold text-white dark:bg-slate-100 dark:text-slate-900">
                      {idx + 1}
                    </span>
                    <span>{hs.label}</span>
                  </div>
                  <select
                    aria-label={`Chọn nhãn cho ${hs.label}`}
                    disabled={disabled}
                    value={labels[hs.id] ?? ''}
                    onChange={(e) => {
                      const next = { ...labels };
                      if (e.target.value) next[hs.id] = e.target.value;
                      else delete next[hs.id];
                      onChange({ type: 'SCIENTIFIC_LABELING', labels: next });
                    }}
                    className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <option value="">-- Chọn nhãn khoa học --</option>
                    {labelChoices.map((choice) => (
                      <option key={choice.id} value={choice.id}>
                        {choice.text}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          </div>
        );
      }

      case 'SHORT_WRITTEN_ANSWER': {
        const text = value?.type === 'SHORT_WRITTEN_ANSWER' ? value.text : '';
        const maxLen = content.maxLength ?? 1000;
        return (
          <div className="space-y-2">
            <textarea
              aria-label="Câu trả lời ngắn"
              disabled={disabled}
              rows={4}
              maxLength={maxLen}
              value={text}
              placeholder={content.placeholder ?? 'Nhập câu trả lời ngắn gọn, rõ ràng thuật ngữ khoa học...'}
              onChange={(e) =>
                onChange({ type: 'SHORT_WRITTEN_ANSWER', text: e.target.value })
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-cyan-400"
            />
            <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
              <span>Hệ thống đối chiếu từ khóa khoa học hoặc chuyển giáo viên chấm theo rubric.</span>
              <span className="font-mono tabular-nums">
                {text.length}/{maxLen}
              </span>
            </div>
          </div>
        );
      }
    }
  };

  return (
    <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
        <span>
          Câu <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">{questionNumber}/{totalQuestions}</span>
          <span aria-hidden="true"> · </span>
          <span>{meta.label}</span>
          <span aria-hidden="true"> · </span>
          <span>{QUESTION_DIFFICULTY_LABELS[question.difficulty]}</span>
        </span>
        <span className="font-mono tabular-nums font-semibold text-slate-700 dark:text-slate-300">
          {question.gradingRule.maxScore} điểm
        </span>
      </div>

      <div className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-sky-700 dark:text-cyan-400">
          {question.topic}
        </p>
        <ScienceContentRenderer
          blocks={content.promptBlocks}
          className="text-base font-medium text-slate-900 dark:text-white"
        />
      </div>

      <div>{renderInteractiveInput()}</div>
    </div>
  );
}
