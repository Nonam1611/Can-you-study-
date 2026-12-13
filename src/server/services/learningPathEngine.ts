import type {
  LearningPathDTO,
  LearningPathEdgeDTO,
  LearningPathGraphDTO,
  LearningPathNodeDTO,
  LearningPathValidationResult,
  LearningStatus,
  LessonDTO,
  LessonPrerequisiteDTO,
  RequiredProgressStatus,
  UserProgressDTO,
} from '../../shared/types.ts';

export interface DirectedEdgeInput {
  sourceId: string;
  targetId: string;
}

/**
 * Checks whether a directed graph contains any cycle using Kahn's algorithm
 * and extracts cycle participant node IDs if a cycle exists.
 */
export function analyzeDirectedAcyclicGraph(
  nodeIds: string[],
  edges: DirectedEdgeInput[],
): { hasCycle: boolean; cycleNodeIds: string[]; topologicalOrder: string[] } {
  const nodeSet = new Set(nodeIds);
  const inDegree = new Map<string, number>();
  const adjacency = new Map<string, string[]>();

  for (const id of nodeSet) {
    inDegree.set(id, 0);
    adjacency.set(id, []);
  }

  for (const edge of edges) {
    if (!nodeSet.has(edge.sourceId) || !nodeSet.has(edge.targetId)) continue;
    if (edge.sourceId === edge.targetId) {
      return {
        hasCycle: true,
        cycleNodeIds: [edge.sourceId],
        topologicalOrder: [],
      };
    }
    adjacency.get(edge.sourceId)!.push(edge.targetId);
    inDegree.set(edge.targetId, (inDegree.get(edge.targetId) ?? 0) + 1);
  }

  const queue: string[] = [];
  for (const [id, deg] of inDegree.entries()) {
    if (deg === 0) queue.push(id);
  }

  const topologicalOrder: string[] = [];
  while (queue.length > 0) {
    const current = queue.shift()!;
    topologicalOrder.push(current);
    for (const next of adjacency.get(current) ?? []) {
      const nextDeg = (inDegree.get(next) ?? 0) - 1;
      inDegree.set(next, nextDeg);
      if (nextDeg === 0) {
        queue.push(next);
      }
    }
  }

  if (topologicalOrder.length < nodeSet.size) {
    const visited = new Set(topologicalOrder);
    const cycleNodeIds = Array.from(nodeSet).filter((id) => !visited.has(id));
    return {
      hasCycle: true,
      cycleNodeIds,
      topologicalOrder,
    };
  }

  return {
    hasCycle: false,
    cycleNodeIds: [],
    topologicalOrder,
  };
}

/**
 * Determines whether adding (sourceId -> targetId) to existing edges would introduce a cycle.
 */
export function wouldEdgeCreateCycle(
  nodeIds: string[],
  existingEdges: DirectedEdgeInput[],
  candidateEdge: DirectedEdgeInput,
): boolean {
  if (candidateEdge.sourceId === candidateEdge.targetId) return true;
  const result = analyzeDirectedAcyclicGraph(nodeIds, [...existingEdges, candidateEdge]);
  return result.hasCycle;
}

/**
 * Validates integrity of a Learning Path DAG prior to publishing or previewing.
 */
export function validateLearningPathDAG(params: {
  nodes: Array<{
    id: string;
    title: string;
    lessonId: string | null;
    nodeType: string;
    publicationStatus: string;
    lessonPublicationStatus?: string | null;
  }>;
  edges: LearningPathEdgeDTO[];
  requirePublishedLessons?: boolean;
}): LearningPathValidationResult {
  const { nodes, edges, requirePublishedLessons = false } = params;
  const errors: string[] = [];
  const warnings: string[] = [];

  if (nodes.length === 0) {
    errors.push('Lộ trình học tập phải có ít nhất một nút nội dung.');
  }

  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const seenEdges = new Set<string>();

  for (const edge of edges) {
    if (!nodeMap.has(edge.sourceNodeId) || !nodeMap.has(edge.targetNodeId)) {
      errors.push(`Cạnh liên kết (${edge.id}) tham chiếu tới nút không thuộc lộ trình.`);
    }
    if (edge.sourceNodeId === edge.targetNodeId) {
      errors.push(`Phát hiện cạnh tự trỏ vào chính nút "${nodeMap.get(edge.sourceNodeId)?.title ?? edge.sourceNodeId}".`);
    }
    const pairKey = `${edge.sourceNodeId}->${edge.targetNodeId}`;
    if (seenEdges.has(pairKey)) {
      warnings.push(`Có cạnh liên kết trùng lặp giữa hai nút.`);
    }
    seenEdges.add(pairKey);
  }

  for (const node of nodes) {
    if (
      requirePublishedLessons &&
      node.lessonId &&
      node.lessonPublicationStatus &&
      node.lessonPublicationStatus !== 'PUBLISHED'
    ) {
      errors.push(
        `Nút "${node.title}" liên kết tới bài học chưa xuất bản (${node.lessonPublicationStatus}).`,
      );
    }
    if (
      !node.lessonId &&
      node.nodeType !== 'CHECKPOINT' &&
      node.nodeType !== 'CHAPTER_ASSESSMENT'
    ) {
      errors.push(`Nút bài học "${node.title}" chưa được gán bài học cụ thể.`);
    }
  }

  const dagCheck = analyzeDirectedAcyclicGraph(
    nodes.map((n) => n.id),
    edges.map((e) => ({ sourceId: e.sourceNodeId, targetId: e.targetNodeId })),
  );

  if (dagCheck.hasCycle) {
    const cycleNames = dagCheck.cycleNodeIds
      .map((id) => nodeMap.get(id)?.title ?? id)
      .slice(0, 4)
      .join(', ');
    errors.push(`Phát hiện phụ thuộc vòng (chu trình) tại các nút: ${cycleNames}.`);
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    hasCycle: dagCheck.hasCycle,
    cycleNodeIds: dagCheck.cycleNodeIds,
    topologicalOrder: dagCheck.topologicalOrder,
  };
}

export function isStatusSatisfying(
  actualStatus: LearningStatus,
  requiredStatus: RequiredProgressStatus,
): boolean {
  if (requiredStatus === 'MASTERED') {
    return actualStatus === 'MASTERED';
  }
  return actualStatus === 'COMPLETED' || actualStatus === 'MASTERED';
}

export interface EvaluatedLessonState {
  learningStatus: LearningStatus;
  isLocked: boolean;
  unlockReason: string | null;
  prerequisiteLessonIds: string[];
  missingPrerequisites: Array<{
    lessonId: string;
    title: string;
    requiredStatus: RequiredProgressStatus;
  }>;
}

/**
 * Evaluates server-side availability and 6-state LearningStatus for every lesson in a course.
 * Combines explicit LessonPrerequisites and active LearningPathEdges while preserving historical
 * COMPLETED/MASTERED/IN_PROGRESS/REVIEW_REQUIRED records.
 */
export function evaluateLessonStates(params: {
  lessons: Array<{ id: string; title: string; isOptional?: boolean }>;
  prerequisites: LessonPrerequisiteDTO[];
  pathNodes?: Array<{ id: string; lessonId: string | null; nodeType: string }>;
  pathEdges?: LearningPathEdgeDTO[];
  progressByLessonId: Map<string, UserProgressDTO>;
}): Map<string, EvaluatedLessonState> {
  const { lessons, prerequisites, pathNodes = [], pathEdges = [], progressByLessonId } = params;
  const lessonTitleById = new Map(lessons.map((l) => [l.id, l.title]));

  // Build lesson -> required predecessor lessons (direct + transitive across non-lesson checkpoint nodes)
  const reqMap = new Map<
    string,
    Array<{ lessonId: string; title: string; requiredStatus: RequiredProgressStatus }>
  >();
  for (const l of lessons) {
    reqMap.set(l.id, []);
  }

  const addPrereq = (
    targetLessonId: string,
    prereqLessonId: string,
    requiredStatus: RequiredProgressStatus,
  ) => {
    if (targetLessonId === prereqLessonId) return;
    const list = reqMap.get(targetLessonId);
    if (!list) return;
    const existing = list.find((item) => item.lessonId === prereqLessonId);
    if (existing) {
      if (requiredStatus === 'MASTERED') {
        existing.requiredStatus = 'MASTERED';
      }
      return;
    }
    list.push({
      lessonId: prereqLessonId,
      title: lessonTitleById.get(prereqLessonId) ?? 'Bài học tiên quyết',
      requiredStatus,
    });
  };

  for (const p of prerequisites) {
    if (lessonTitleById.has(p.lessonId) && lessonTitleById.has(p.prerequisiteLessonId)) {
      addPrereq(p.lessonId, p.prerequisiteLessonId, p.requiredStatus);
    }
  }

  // Also map LearningPathEdges (skipping through milestone nodes that have lessonId === null)
  if (pathNodes.length > 0 && pathEdges.length > 0) {
    const nodeById = new Map(pathNodes.map((n) => [n.id, n]));
    const incomingEdgesByNode = new Map<string, LearningPathEdgeDTO[]>();
    for (const edge of pathEdges) {
      const list = incomingEdgesByNode.get(edge.targetNodeId) ?? [];
      list.push(edge);
      incomingEdgesByNode.set(edge.targetNodeId, list);
    }

    const resolveUpstreamLessons = (
      nodeId: string,
      visited: Set<string>,
    ): Array<{ lessonId: string; requiredStatus: RequiredProgressStatus }> => {
      const incoming = incomingEdgesByNode.get(nodeId) ?? [];
      const results: Array<{ lessonId: string; requiredStatus: RequiredProgressStatus }> = [];
      for (const edge of incoming) {
        if (visited.has(edge.sourceNodeId)) continue;
        visited.add(edge.sourceNodeId);
        const srcNode = nodeById.get(edge.sourceNodeId);
        if (!srcNode) continue;
        if (srcNode.lessonId) {
          results.push({
            lessonId: srcNode.lessonId,
            requiredStatus: edge.minRequiredStatus,
          });
        } else {
          results.push(...resolveUpstreamLessons(srcNode.id, visited));
        }
      }
      return results;
    };

    for (const node of pathNodes) {
      if (!node.lessonId) continue;
      const upstream = resolveUpstreamLessons(node.id, new Set([node.id]));
      for (const req of upstream) {
        if (lessonTitleById.has(req.lessonId)) {
          addPrereq(node.lessonId, req.lessonId, req.requiredStatus);
        }
      }
    }
  }

  const evaluated = new Map<string, EvaluatedLessonState>();

  for (const lesson of lessons) {
    const progress = progressByLessonId.get(lesson.id);
    const prereqs = reqMap.get(lesson.id) ?? [];
    const missing = prereqs.filter((req) => {
      const prereqProgress = progressByLessonId.get(req.lessonId);
      const actualStatus: LearningStatus = prereqProgress?.status ?? 'AVAILABLE';
      return !isStatusSatisfying(actualStatus, req.requiredStatus);
    });

    // Historical progress preservation: if user already started/completed/mastered, never lock them out
    if (
      progress &&
      (progress.status === 'COMPLETED' ||
        progress.status === 'MASTERED' ||
        progress.status === 'IN_PROGRESS' ||
        progress.status === 'REVIEW_REQUIRED')
    ) {
      evaluated.set(lesson.id, {
        learningStatus: progress.status,
        isLocked: false,
        unlockReason: null,
        prerequisiteLessonIds: prereqs.map((p) => p.lessonId),
        missingPrerequisites: missing,
      });
      continue;
    }

    if (missing.length > 0) {
      const names = missing
        .slice(0, 2)
        .map((m) => m.title)
        .join(', ');
      const suffix = missing.length > 2 ? ` và ${missing.length - 2} bài khác` : '';
      evaluated.set(lesson.id, {
        learningStatus: 'LOCKED',
        isLocked: true,
        unlockReason: `Cần hoàn thành trước: ${names}${suffix}`,
        prerequisiteLessonIds: prereqs.map((p) => p.lessonId),
        missingPrerequisites: missing,
      });
    } else {
      evaluated.set(lesson.id, {
        learningStatus: 'AVAILABLE',
        isLocked: false,
        unlockReason: null,
        prerequisiteLessonIds: prereqs.map((p) => p.lessonId),
        missingPrerequisites: [],
      });
    }
  }

  return evaluated;
}

/**
 * Builds the full LearningPathGraphDTO with topological ordering, validation,
 * node-by-node unlock state, and next recommended lesson.
 */
export function buildLearningPathGraph(params: {
  learningPath: LearningPathDTO;
  rawNodes: Array<
    Omit<
      LearningPathNodeDTO,
      | 'learningStatus'
      | 'isLocked'
      | 'unlockReason'
      | 'prerequisiteNodeIds'
      | 'missingPrerequisites'
    > & { lessonPublicationStatus?: string | null }
  >;
  edges: LearningPathEdgeDTO[];
  prerequisites: LessonPrerequisiteDTO[];
  lessonStates: Map<string, EvaluatedLessonState>;
  requirePublishedLessons?: boolean;
}): LearningPathGraphDTO {
  const {
    learningPath,
    rawNodes,
    edges,
    prerequisites,
    lessonStates,
    requirePublishedLessons = false,
  } = params;

  const validation = validateLearningPathDAG({
    nodes: rawNodes.map((n) => ({
      id: n.id,
      title: n.title,
      lessonId: n.lessonId,
      nodeType: n.nodeType,
      publicationStatus: n.publicationStatus,
      lessonPublicationStatus: n.lessonPublicationStatus,
    })),
    edges,
    requirePublishedLessons,
  });

  const nodeById = new Map(rawNodes.map((n) => [n.id, n]));
  const incomingEdges = new Map<string, LearningPathEdgeDTO[]>();
  for (const edge of edges) {
    const list = incomingEdges.get(edge.targetNodeId) ?? [];
    list.push(edge);
    incomingEdges.set(edge.targetNodeId, list);
  }

  // First evaluate lesson-backed nodes, then milestone nodes (CHECKPOINT / CHAPTER_ASSESSMENT)
  const resolvedNodeStatuses = new Map<string, LearningStatus>();

  for (const node of rawNodes) {
    if (node.lessonId) {
      const state = lessonStates.get(node.lessonId);
      resolvedNodeStatuses.set(node.id, state?.learningStatus ?? 'AVAILABLE');
    }
  }

  // Evaluate milestone nodes in topological order (fallback to sortOrder)
  const orderIds =
    validation.topologicalOrder.length === rawNodes.length
      ? validation.topologicalOrder
      : rawNodes.map((n) => n.id);

  for (const nodeId of orderIds) {
    const node = nodeById.get(nodeId);
    if (!node || node.lessonId) continue;

    const incoming = incomingEdges.get(nodeId) ?? [];
    if (incoming.length === 0) {
      resolvedNodeStatuses.set(nodeId, 'AVAILABLE');
      continue;
    }

    const allIncomingSatisfied = incoming.every((edge) => {
      const srcStatus = resolvedNodeStatuses.get(edge.sourceNodeId) ?? 'LOCKED';
      return isStatusSatisfying(srcStatus, edge.minRequiredStatus);
    });

    resolvedNodeStatuses.set(nodeId, allIncomingSatisfied ? 'COMPLETED' : 'LOCKED');
  }

  const enrichedNodes: LearningPathNodeDTO[] = rawNodes.map((node) => {
    const incoming = incomingEdges.get(node.id) ?? [];
    const prereqNodeIds = incoming.map((e) => e.sourceNodeId);

    if (node.lessonId) {
      const lState = lessonStates.get(node.lessonId);
      const status = lState?.learningStatus ?? 'AVAILABLE';
      const missingFromEdges = incoming
        .filter((e) => {
          const srcStatus = resolvedNodeStatuses.get(e.sourceNodeId) ?? 'LOCKED';
          return !isStatusSatisfying(srcStatus, e.minRequiredStatus);
        })
        .map((e) => {
          const srcNode = nodeById.get(e.sourceNodeId);
          return {
            nodeId: e.sourceNodeId,
            lessonId: srcNode?.lessonId ?? null,
            title: srcNode?.title ?? 'Chặng tiên quyết',
            requiredStatus: e.minRequiredStatus,
          };
        });

      const missingPrereqs =
        lState && lState.missingPrerequisites.length > 0
          ? lState.missingPrerequisites.map((m) => ({
              nodeId:
                rawNodes.find((rn) => rn.lessonId === m.lessonId)?.id ?? m.lessonId,
              lessonId: m.lessonId,
              title: m.title,
              requiredStatus: m.requiredStatus,
            }))
          : missingFromEdges;

      return {
        ...node,
        learningStatus: status,
        isLocked: lState?.isLocked ?? status === 'LOCKED',
        unlockReason: lState?.unlockReason ?? null,
        prerequisiteNodeIds: prereqNodeIds,
        missingPrerequisites: missingPrereqs,
      };
    }

    // Milestone node (CHECKPOINT / CHAPTER_ASSESSMENT)
    const milestoneStatus = resolvedNodeStatuses.get(node.id) ?? 'LOCKED';
    const missing = incoming
      .filter((e) => {
        const srcStatus = resolvedNodeStatuses.get(e.sourceNodeId) ?? 'LOCKED';
        return !isStatusSatisfying(srcStatus, e.minRequiredStatus);
      })
      .map((e) => {
        const srcNode = nodeById.get(e.sourceNodeId);
        return {
          nodeId: e.sourceNodeId,
          lessonId: srcNode?.lessonId ?? null,
          title: srcNode?.title ?? 'Chặng tiên quyết',
          requiredStatus: e.minRequiredStatus,
        };
      });

    return {
      ...node,
      learningStatus: milestoneStatus,
      isLocked: milestoneStatus === 'LOCKED',
      unlockReason:
        missing.length > 0
          ? `Hoàn thành ${missing.map((m) => m.title).slice(0, 2).join(', ')} để mở khóa mốc này.`
          : null,
      prerequisiteNodeIds: prereqNodeIds,
      missingPrerequisites: missing,
    };
  });

  // Determine recommended next node/lesson (IN_PROGRESS -> REVIEW_REQUIRED -> AVAILABLE core -> AVAILABLE any)
  const lessonNodes = enrichedNodes.filter((n) => n.lessonId !== null);
  const nextNode =
    lessonNodes.find((n) => n.learningStatus === 'IN_PROGRESS') ??
    lessonNodes.find((n) => n.learningStatus === 'REVIEW_REQUIRED') ??
    lessonNodes.find((n) => n.learningStatus === 'AVAILABLE' && n.lane === 'CORE') ??
    lessonNodes.find((n) => n.learningStatus === 'AVAILABLE') ??
    null;

  let availableNodes = 0;
  let inProgressNodes = 0;
  let completedNodes = 0;
  let masteredNodes = 0;
  let lockedNodes = 0;
  let reviewRequiredNodes = 0;

  for (const n of enrichedNodes) {
    switch (n.learningStatus) {
      case 'AVAILABLE':
        availableNodes += 1;
        break;
      case 'IN_PROGRESS':
        inProgressNodes += 1;
        break;
      case 'COMPLETED':
        completedNodes += 1;
        break;
      case 'MASTERED':
        masteredNodes += 1;
        break;
      case 'REVIEW_REQUIRED':
        reviewRequiredNodes += 1;
        break;
      case 'LOCKED':
        lockedNodes += 1;
        break;
    }
  }

  const totalLessonNodes = lessonNodes.length;
  const doneLessonNodes = lessonNodes.filter(
    (n) => n.learningStatus === 'COMPLETED' || n.learningStatus === 'MASTERED',
  ).length;

  return {
    learningPath,
    nodes: enrichedNodes,
    edges,
    prerequisites,
    validation,
    nextRecommendedNodeId: nextNode?.id ?? null,
    nextRecommendedLessonId: nextNode?.lessonId ?? null,
    progressSummary: {
      totalNodes: enrichedNodes.length,
      availableNodes,
      inProgressNodes,
      completedNodes,
      masteredNodes,
      lockedNodes,
      reviewRequiredNodes,
      completionPercent:
        totalLessonNodes > 0 ? Math.round((doneLessonNodes / totalLessonNodes) * 100) : 0,
    },
  };
}

export type { LessonDTO };
