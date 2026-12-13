import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Eye, GitBranch, Plus, ShieldAlert, Trash2 } from 'lucide-react';
import { LearningPathMap } from '../LearningPathMap.tsx';
import { Button } from '../ui/button.tsx';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card.tsx';
import { Input, Label } from '../ui/input.tsx';
import { apiRequest, ApiClientError } from '../../lib/api.ts';
import {
  NODE_TYPE_LABELS,
  PUBLICATION_STATUS_LABELS,
  resolveSubjectVisual,
} from '../../lib/subjectAssets.ts';
import type {
  CourseDTO,
  LearningPathEdgeType,
  LearningPathGraphDTO,
  LearningPathLane,
  LearningPathNodeType,
  LearningPathValidationResult,
  PublicationStatus,
  RequiredProgressStatus,
  SubjectDTO,
  UnitWithLessonsDTO,
} from '../../shared/types.ts';

interface LearningPathBuilderTabProps {
  courses: CourseDTO[];
  subjects: SubjectDTO[];
  selectedCourseId: string;
  onSelectCourseId: (id: string) => void;
  isAdmin: boolean;
  onFeedback: (msg: { type: 'success' | 'error'; text: string } | null) => void;
  onDataChanged: () => Promise<void>;
}

export function LearningPathBuilderTab({
  courses,
  subjects,
  selectedCourseId,
  onSelectCourseId,
  isAdmin,
  onFeedback,
  onDataChanged,
}: LearningPathBuilderTabProps) {
  const [graph, setGraph] = useState<LearningPathGraphDTO | null>(null);
  const [units, setUnits] = useState<UnitWithLessonsDTO[]>([]);
  const [loading, setLoading] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [validationResult, setValidationResult] = useState<LearningPathValidationResult | null>(null);

  // Create path form
  const [pathTitle, setPathTitle] = useState('');
  const [pathSlug, setPathSlug] = useState('');
  const [pathDesc, setPathDesc] = useState('');

  // Create node form
  const [nodeType, setNodeType] = useState<LearningPathNodeType>('CORE_LESSON');
  const [nodeLessonId, setNodeLessonId] = useState<string>('');
  const [nodeUnitId, setNodeUnitId] = useState<string>('');
  const [nodeTitle, setNodeTitle] = useState('');
  const [nodeLane, setNodeLane] = useState<LearningPathLane>('CORE');
  const [nodeTierIndex, setNodeTierIndex] = useState(0);

  // Create edge form
  const [sourceNodeId, setSourceNodeId] = useState('');
  const [targetNodeId, setTargetNodeId] = useState('');
  const [edgeType, setEdgeType] = useState<LearningPathEdgeType>('SEQUENCE');
  const [minRequiredStatus, setMinRequiredStatus] = useState<RequiredProgressStatus>('COMPLETED');

  const loadPathAndStructure = useCallback(async () => {
    if (!selectedCourseId) return;
    setLoading(true);
    try {
      const [pathRes, structRes] = await Promise.all([
        apiRequest<{ learningPath: LearningPathGraphDTO | null }>(
          `/api/admin/courses/${selectedCourseId}/learning-path`,
        ),
        apiRequest<{ units: UnitWithLessonsDTO[] }>(
          `/api/admin/courses/${selectedCourseId}/structure`,
        ),
      ]);
      setGraph(pathRes.learningPath);
      setUnits(structRes.units);
      setValidationResult(pathRes.learningPath?.validation ?? null);

      const selectedCourse = courses.find((c) => c.id === selectedCourseId);
      if (selectedCourse && !pathRes.learningPath) {
        setPathTitle(`Lộ trình chuẩn · ${selectedCourse.title}`);
        setPathSlug(`${selectedCourse.slug}-path`);
        setPathDesc(`Bản đồ lộ trình DAG cho ${selectedCourse.title}`);
      }

      if (structRes.units[0] && !nodeUnitId) {
        setNodeUnitId(structRes.units[0].id);
      }
      const nodes = pathRes.learningPath?.nodes ?? [];
      if (nodes.length >= 2) {
        setSourceNodeId(nodes[0].id);
        setTargetNodeId(nodes[1].id);
      } else if (nodes.length === 1) {
        setSourceNodeId(nodes[0].id);
        setTargetNodeId(nodes[0].id);
      }
      setNodeTierIndex(nodes.length);
    } catch (err) {
      onFeedback({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Không thể tải lộ trình khóa học.',
      });
    } finally {
      setLoading(false);
    }
  }, [selectedCourseId, courses]);

  useEffect(() => {
    void loadPathAndStructure();
  }, [loadPathAndStructure]);

  const handleCreatePath = async (e: React.FormEvent) => {
    e.preventDefault();
    onFeedback(null);
    try {
      await apiRequest('/api/admin/learning-paths', {
        method: 'POST',
        body: JSON.stringify({
          courseId: selectedCourseId,
          title: pathTitle,
          slug: pathSlug,
          description: pathDesc,
          isDefault: true,
          publicationStatus: 'DRAFT',
        }),
      });
      onFeedback({ type: 'success', text: 'Đã khởi tạo lộ trình học tập mới (Bản nháp).' });
      await loadPathAndStructure();
      await onDataChanged();
    } catch (err) {
      onFeedback({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Không thể tạo lộ trình.',
      });
    }
  };

  const handleValidateDag = async () => {
    if (!graph) return;
    onFeedback(null);
    try {
      const res = await apiRequest<{ validation: LearningPathValidationResult }>(
        `/api/admin/learning-paths/${graph.learningPath.id}/validate`,
        { method: 'POST' },
      );
      setValidationResult(res.validation);
      onFeedback({
        type: res.validation.valid ? 'success' : 'error',
        text: res.validation.valid
          ? `Đồ thị DAG hợp lệ (${res.validation.topologicalOrder.length} nút, không có chu trình).`
          : `Lộ trình chưa hợp lệ: ${res.validation.errors.join(' ')}`,
      });
    } catch (err) {
      onFeedback({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Lỗi kiểm tra DAG.',
      });
    }
  };

  const handleTransitionPath = async (targetStatus: PublicationStatus) => {
    if (!graph) return;
    onFeedback(null);
    try {
      await apiRequest('/api/admin/publication', {
        method: 'POST',
        body: JSON.stringify({
          entityType: 'LEARNING_PATH',
          entityId: graph.learningPath.id,
          targetStatus,
          changeNote: `Chuyển trạng thái lộ trình sang ${PUBLICATION_STATUS_LABELS[targetStatus]}`,
        }),
      });
      onFeedback({
        type: 'success',
        text: `Đã chuyển lộ trình sang trạng thái ${PUBLICATION_STATUS_LABELS[targetStatus]}.`,
      });
      await loadPathAndStructure();
      await onDataChanged();
    } catch (err) {
      onFeedback({
        type: 'error',
        text:
          err instanceof ApiClientError
            ? err.message
            : 'Không thể cập nhật trạng thái lộ trình.',
      });
    }
  };

  const handleAddNode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!graph) return;
    onFeedback(null);
    try {
      await apiRequest('/api/admin/learning-paths/nodes', {
        method: 'POST',
        body: JSON.stringify({
          learningPathId: graph.learningPath.id,
          lessonId: nodeLessonId || null,
          unitId: nodeUnitId || null,
          nodeType,
          title: nodeTitle,
          lane: nodeLane,
          tierIndex: Number(nodeTierIndex),
          sortOrder: graph.nodes.length + 1,
          isRequired: nodeType !== 'OPTIONAL_LESSON',
          publicationStatus: 'PUBLISHED',
        }),
      });
      setNodeTitle('');
      onFeedback({ type: 'success', text: 'Đã thêm nút mới vào lộ trình.' });
      await loadPathAndStructure();
    } catch (err) {
      onFeedback({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Không thể thêm nút lộ trình.',
      });
    }
  };

  const handleAddEdge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!graph || !sourceNodeId || !targetNodeId) return;
    onFeedback(null);
    try {
      await apiRequest('/api/admin/learning-paths/edges', {
        method: 'POST',
        body: JSON.stringify({
          learningPathId: graph.learningPath.id,
          sourceNodeId,
          targetNodeId,
          edgeType,
          minRequiredStatus,
        }),
      });
      onFeedback({ type: 'success', text: 'Đã thêm liên kết DAG giữa hai nút.' });
      await loadPathAndStructure();
    } catch (err) {
      onFeedback({
        type: 'error',
        text:
          err instanceof ApiClientError
            ? err.message
            : 'Không thể tạo liên kết (kiểm tra vòng lặp DAG).',
      });
    }
  };

  const handleDeleteEdge = async (edgeId: string) => {
    onFeedback(null);
    try {
      await apiRequest(`/api/admin/learning-paths/edges/${edgeId}`, {
        method: 'DELETE',
      });
      onFeedback({ type: 'success', text: 'Đã xóa liên kết khỏi đồ thị.' });
      await loadPathAndStructure();
    } catch (err) {
      onFeedback({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Không thể xóa liên kết.',
      });
    }
  };

  const selectedCourse = courses.find((c) => c.id === selectedCourseId);
  const selectedSubject = subjects.find((s) => s.id === selectedCourse?.subjectId);
  const accentColor = resolveSubjectVisual(selectedSubject).accentHex;

  const allLessons = units.flatMap((u) => u.lessons.map((l) => ({ ...l, unitTitle: u.title })));
  const nodeMap = new Map((graph?.nodes ?? []).map((n) => [n.id, n]));

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Trình dựng Lộ trình Học tập (DAG Path Builder)</CardTitle>
          <CardDescription>
            Quản lý nút bài học, mốc kiểm tra, nhánh nâng cao, liên kết điều kiện và kiểm tra tính hợp lệ không chu trình (DAG).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <select
              aria-label="Chọn khóa học cho lộ trình"
              value={selectedCourseId}
              onChange={(e) => onSelectCourseId(e.target.value)}
              className="flex min-h-10 w-full max-w-lg rounded-lg border border-slate-300 bg-white px-3.5 text-sm dark:border-slate-700 dark:bg-slate-950"
            >
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.subjectName} — {c.title}
                </option>
              ))}
            </select>

            {graph && (
              <div className="flex flex-wrap items-center gap-2">
                <Button type="button" size="sm" variant="outline" onClick={handleValidateDag}>
                  <GitBranch className="h-4 w-4" />
                  Kiểm tra DAG
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setShowPreview((v) => !v)}
                >
                  <Eye className="h-4 w-4" />
                  {showPreview ? 'Ẩn bản xem trước' : 'Xem trước lộ trình'}
                </Button>
              </div>
            )}
          </div>

          {loading ? (
            <div className="h-40 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />
          ) : !graph ? (
            <form
              onSubmit={handleCreatePath}
              className="grid gap-4 rounded-xl border border-slate-200 p-4 sm:grid-cols-2 dark:border-slate-800"
            >
              <div className="sm:col-span-2">
                <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                  Khóa học này chưa có Lộ trình học tập mặc định
                </h3>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="lp-title">Tên lộ trình</Label>
                <Input
                  id="lp-title"
                  required
                  value={pathTitle}
                  onChange={(e) => setPathTitle(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="lp-slug">Slug lộ trình</Label>
                <Input
                  id="lp-slug"
                  required
                  pattern="^[a-z0-9\-]+$"
                  value={pathSlug}
                  onChange={(e) => setPathSlug(e.target.value)}
                />
              </div>
              <div className="sm:col-span-2 flex justify-end">
                <Button type="submit" size="sm">
                  <Plus className="h-4 w-4" />
                  Khởi tạo lộ trình
                </Button>
              </div>
            </form>
          ) : (
            <div className="space-y-5">
              {/* Path status and workflow actions */}
              <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-900/60">
                <div className="space-y-1">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Phiên bản v{graph.learningPath.version} · Trạng thái:{' '}
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {PUBLICATION_STATUS_LABELS[graph.learningPath.publicationStatus]}
                    </span>
                    {' · '}
                    <span className="font-mono tabular-nums">
                      {graph.nodes.length} nút / {graph.edges.length} liên kết
                    </span>
                  </p>
                  <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    {graph.learningPath.title}
                  </h3>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {graph.learningPath.publicationStatus !== 'REVIEW' && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => void handleTransitionPath('REVIEW')}
                    >
                      Gửi duyệt
                    </Button>
                  )}
                  {isAdmin && graph.learningPath.publicationStatus !== 'PUBLISHED' && (
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => void handleTransitionPath('PUBLISHED')}
                    >
                      Xuất bản lộ trình
                    </Button>
                  )}
                  {isAdmin && graph.learningPath.publicationStatus !== 'ARCHIVED' && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => void handleTransitionPath('ARCHIVED')}
                    >
                      Lưu trữ
                    </Button>
                  )}
                </div>
              </div>

              {validationResult && (
                <div
                  className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-xs ${
                    validationResult.valid
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-200'
                      : 'border-red-200 bg-red-50 text-red-900 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-200'
                  }`}
                >
                  {validationResult.valid ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  ) : (
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                  )}
                  <div className="space-y-1">
                    <p className="font-semibold">
                      {validationResult.valid
                        ? `Đồ thị DAG hợp lệ · ${validationResult.topologicalOrder.length} nút theo thứ tự topo`
                        : 'Đồ thị DAG phát hiện lỗi'}
                    </p>
                    {validationResult.errors.map((err, i) => (
                      <p key={i}>• {err}</p>
                    ))}
                    {validationResult.warnings.map((w, i) => (
                      <p key={i} className="opacity-85">
                        Cảnh báo: {w}
                      </p>
                    ))}
                  </div>
                </div>
              )}

              {/* Preview Map */}
              {showPreview && (
                <div className="rounded-xl border border-slate-200 bg-slate-50/40 p-4 dark:border-slate-800 dark:bg-slate-950/40">
                  <LearningPathMap
                    graph={graph}
                    units={units}
                    accentColor={accentColor}
                    onSelectNode={() => {}}
                  />
                </div>
              )}

              {/* Add Node + Add Edge forms */}
              <div className="grid gap-6 md:grid-cols-2">
                <form
                  onSubmit={handleAddNode}
                  className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-800"
                >
                  <h4 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                    Thêm nút vào lộ trình
                  </h4>
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label>Loại nút</Label>
                      <select
                        value={nodeType}
                        onChange={(e) => setNodeType(e.target.value as LearningPathNodeType)}
                        className="flex min-h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                      >
                        {(Object.keys(NODE_TYPE_LABELS) as LearningPathNodeType[]).map((t) => (
                          <option key={t} value={t}>
                            {NODE_TYPE_LABELS[t]}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <Label>Làn (Lane)</Label>
                      <select
                        value={nodeLane}
                        onChange={(e) => setNodeLane(e.target.value as LearningPathLane)}
                        className="flex min-h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                      >
                        <option value="CORE">Trục chính (CORE)</option>
                        <option value="BRANCH_LEFT">Nhánh trái (Tự chọn/Ôn)</option>
                        <option value="BRANCH_RIGHT">Nhánh phải (Nâng cao)</option>
                      </select>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <Label>Gắn bài học (tùy chọn với Mốc kiểm tra)</Label>
                    <select
                      value={nodeLessonId}
                      onChange={(e) => {
                        const lid = e.target.value;
                        setNodeLessonId(lid);
                        const found = allLessons.find((l) => l.id === lid);
                        if (found) {
                          setNodeUnitId(found.unitId);
                          if (!nodeTitle) setNodeTitle(found.title);
                        }
                      }}
                      className="flex min-h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                    >
                      <option value="">-- Không gắn bài học --</option>
                      {allLessons.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.unitTitle} — {l.title}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid gap-2.5 sm:grid-cols-3">
                    <div className="space-y-1 sm:col-span-2">
                      <Label>Tiêu đề nút</Label>
                      <Input
                        required
                        placeholder="Ví dụ: Mốc kiểm tra Chương 1"
                        value={nodeTitle}
                        onChange={(e) => setNodeTitle(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>Tầng (Tier)</Label>
                      <Input
                        type="number"
                        min={0}
                        value={nodeTierIndex}
                        onChange={(e) => setNodeTierIndex(Number(e.target.value))}
                      />
                    </div>
                  </div>

                  <Button type="submit" size="sm">
                    <Plus className="h-4 w-4" />
                    Thêm nút
                  </Button>
                </form>

                <form
                  onSubmit={handleAddEdge}
                  className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-800"
                >
                  <h4 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                    Thêm liên kết điều kiện (DAG Edge)
                  </h4>
                  <div className="space-y-1">
                    <Label>Nút nguồn (hoàn thành trước)</Label>
                    <select
                      value={sourceNodeId}
                      onChange={(e) => setSourceNodeId(e.target.value)}
                      className="flex min-h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                    >
                      {graph.nodes.map((n) => (
                        <option key={n.id} value={n.id}>
                          [T{n.tierIndex}] {n.title}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label>Nút đích (được mở khóa)</Label>
                    <select
                      value={targetNodeId}
                      onChange={(e) => setTargetNodeId(e.target.value)}
                      className="flex min-h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                    >
                      {graph.nodes.map((n) => (
                        <option key={n.id} value={n.id}>
                          [T{n.tierIndex}] {n.title}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid gap-2.5 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label>Loại liên kết</Label>
                      <select
                        value={edgeType}
                        onChange={(e) => setEdgeType(e.target.value as LearningPathEdgeType)}
                        className="flex min-h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                      >
                        <option value="SEQUENCE">Tuần tự (SEQUENCE)</option>
                        <option value="PREREQUISITE">Tiên quyết (PREREQUISITE)</option>
                        <option value="BRANCH">Nhánh (BRANCH)</option>
                        <option value="REVIEW_LINK">Ôn tập (REVIEW_LINK)</option>
                      </select>
                    </div>
                    <div className="space-y-1">
                      <Label>Yêu cầu nguồn</Label>
                      <select
                        value={minRequiredStatus}
                        onChange={(e) =>
                          setMinRequiredStatus(e.target.value as RequiredProgressStatus)
                        }
                        className="flex min-h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                      >
                        <option value="COMPLETED">Đã hoàn thành</option>
                        <option value="MASTERED">Đã thành thạo</option>
                      </select>
                    </div>
                  </div>

                  <Button type="submit" size="sm" disabled={graph.nodes.length < 2}>
                    <Plus className="h-4 w-4" />
                    Thêm liên kết
                  </Button>
                </form>
              </div>

              {/* Edges List */}
              <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400">
                    <tr>
                      <th className="px-4 py-2.5 font-medium">Nút nguồn</th>
                      <th className="px-4 py-2.5 font-medium">Nút đích</th>
                      <th className="px-4 py-2.5 font-medium">Loại / Yêu cầu</th>
                      <th className="px-4 py-2.5 text-right font-medium">Xóa</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {graph.edges.map((edge) => (
                      <tr key={edge.id}>
                        <td className="px-4 py-2.5 font-medium text-slate-900 dark:text-slate-100">
                          {nodeMap.get(edge.sourceNodeId)?.title ?? edge.sourceNodeId}
                        </td>
                        <td className="px-4 py-2.5 text-slate-700 dark:text-slate-300">
                          {nodeMap.get(edge.targetNodeId)?.title ?? edge.targetNodeId}
                        </td>
                        <td className="px-4 py-2.5 text-slate-500 dark:text-slate-400">
                          {edge.edgeType} · {edge.minRequiredStatus}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <button
                            type="button"
                            aria-label="Xóa liên kết"
                            onClick={() => void handleDeleteEdge(edge.id)}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-950/40 dark:hover:text-red-300 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
