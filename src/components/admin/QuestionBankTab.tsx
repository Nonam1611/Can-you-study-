import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  Eye,
  History,
  Layers,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { apiRequest, ApiClientError } from '../../lib/api.ts';
import { PUBLICATION_STATUS_LABELS } from '../../lib/subjectAssets.ts';
import {
  DEFAULT_GRADING_RULE,
  QUESTION_DIFFICULTIES,
  QUESTION_DIFFICULTY_LABELS,
  QUESTION_TYPE_REGISTRY,
  QUESTION_TYPES,
} from '../../shared/questionRegistry.ts';
import type {
  CourseDTO,
  FeedbackMode,
  LessonActivityDTO,
  LessonActivityType,
  ManualReviewStatus,
  PublicationStatus,
  QuestionAnswerKey,
  QuestionContentPayload,
  QuestionDifficulty,
  QuestionDTO,
  QuestionExplanationDTO,
  QuestionType,
  QuestionVersionDTO,
  ScienceBlock,
  SubjectDTO,
  UnitWithLessonsDTO,
} from '../../shared/types.ts';
import { ScienceContentRenderer } from '../science/ScienceContentRenderer.tsx';
import { Button } from '../ui/button.tsx';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card.tsx';
import { Input, Label } from '../ui/input.tsx';

interface PendingManualReviewItem {
  gradingResultId: string;
  sessionId: string;
  lessonId: string;
  lessonTitle: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  questionId: string;
  questionTopic: string;
  promptBlocks: ScienceBlock[];
  studentAnswerText: string;
  acceptedAnswers: string[];
  requiredKeywords: string[];
  maxScore: number;
  rubricCriteria: Array<{ id: string; label: string; points: number }>;
  manualReviewStatus: ManualReviewStatus;
  gradedAt: string;
}

interface QuestionBankTabProps {
  subjects: SubjectDTO[];
  courses: CourseDTO[];
  isAdmin: boolean;
  onFeedback: (feedback: { type: 'success' | 'error'; text: string } | null) => void;
  onDataChanged: () => Promise<void>;
}

function buildStarterTemplate(type: QuestionType): {
  content: QuestionContentPayload;
  answerKey: QuestionAnswerKey;
  sampleAnswer: string;
} {
  switch (type) {
    case 'MULTIPLE_CHOICE':
      return {
        content: {
          promptBlocks: [{ type: 'text', text: 'Nhập nội dung câu hỏi trắc nghiệm khoa học...' }],
          options: [
            { id: 'opt-a', key: 'A', text: 'Phương án A', blocks: [] },
            { id: 'opt-b', key: 'B', text: 'Phương án B', blocks: [] },
            { id: 'opt-c', key: 'C', text: 'Phương án C', blocks: [] },
            { id: 'opt-d', key: 'D', text: 'Phương án D', blocks: [] },
          ],
        },
        answerKey: { correctOptionId: 'opt-a' },
        sampleAnswer: JSON.stringify({ type: 'MULTIPLE_CHOICE', selectedOptionId: 'opt-a' }),
      };
    case 'MULTIPLE_SELECT':
      return {
        content: {
          promptBlocks: [{ type: 'text', text: 'Chọn tất cả các nhận định đúng:' }],
          options: [
            { id: 'opt-1', key: 'A', text: 'Nhận định đúng 1', blocks: [] },
            { id: 'opt-2', key: 'B', text: 'Nhận định đúng 2', blocks: [] },
            { id: 'opt-3', key: 'C', text: 'Nhận định nhiễu', blocks: [] },
          ],
        },
        answerKey: { correctOptionIds: ['opt-1', 'opt-2'] },
        sampleAnswer: JSON.stringify({
          type: 'MULTIPLE_SELECT',
          selectedOptionIds: ['opt-1', 'opt-2'],
        }),
      };
    case 'FILL_IN_THE_BLANK':
      return {
        content: {
          promptBlocks: [{ type: 'text', text: 'Hoàn thành phát biểu khoa học bằng từ khóa:' }],
          blanksCount: 1,
          blankPlaceholders: ['Nhập thuật ngữ'],
        },
        answerKey: {
          blankAcceptedAnswers: [{ blankIndex: 0, accepted: ['proton'], caseSensitive: false }],
        },
        sampleAnswer: JSON.stringify({ type: 'FILL_IN_THE_BLANK', blanks: ['proton'] }),
      };
    case 'MATCHING_PAIRS':
      return {
        content: {
          promptBlocks: [{ type: 'text', text: 'Ghép cặp các khái niệm tương ứng:' }],
          leftItems: [
            { id: 'l1', text: 'Kí hiệu H' },
            { id: 'l2', text: 'Kí hiệu O' },
          ],
          rightItems: [
            { id: 'r1', text: 'Hydrogen (M = 1)' },
            { id: 'r2', text: 'Oxygen (M = 16)' },
          ],
        },
        answerKey: { correctPairs: { l1: 'r1', l2: 'r2' } },
        sampleAnswer: JSON.stringify({
          type: 'MATCHING_PAIRS',
          pairs: { l1: 'r1', l2: 'r2' },
        }),
      };
    case 'ORDERING':
      return {
        content: {
          promptBlocks: [{ type: 'text', text: 'Sắp xếp các bước thí nghiệm theo đúng trình tự:' }],
          orderItems: [
            { id: 's1', text: 'Bước 1: Chuẩn bị mẫu thử' },
            { id: 's2', text: 'Bước 2: Tiến hành phản ứng' },
            { id: 's3', text: 'Bước 3: Quan sát kết quả' },
          ],
        },
        answerKey: { correctOrder: ['s1', 's2', 's3'] },
        sampleAnswer: JSON.stringify({ type: 'ORDERING', orderedIds: ['s1', 's2', 's3'] }),
      };
    case 'DRAG_AND_DROP':
      return {
        content: {
          promptBlocks: [{ type: 'text', text: 'Phân loại các nguyên tố sau:' }],
          dragItems: [
            { id: 'd1', text: 'Na' },
            { id: 'd2', text: 'Cl' },
          ],
          dropZones: [
            { id: 'z1', title: 'Kim loại' },
            { id: 'z2', title: 'Phi kim' },
          ],
        },
        answerKey: { correctPlacements: { d1: 'z1', d2: 'z2' } },
        sampleAnswer: JSON.stringify({
          type: 'DRAG_AND_DROP',
          placements: { d1: 'z1', d2: 'z2' },
        }),
      };
    case 'NUMERICAL_CALCULATION':
      return {
        content: {
          promptBlocks: [{ type: 'text', text: 'Tính giá trị đại lượng (kèm đơn vị chuẩn):' }],
          unitOptions: ['mol', 'g', 'M'],
          expectedUnitHint: 'mol',
        },
        answerKey: {
          numerical: {
            targetValue: 0.5,
            acceptedUnit: 'mol',
            unitRequired: true,
            toleranceAbs: 0.01,
            toleranceRel: 0.02,
          },
        },
        sampleAnswer: JSON.stringify({
          type: 'NUMERICAL_CALCULATION',
          rawValue: '0.5',
          unit: 'mol',
        }),
      };
    case 'EQUATION_COMPLETION':
      return {
        content: {
          promptBlocks: [{ type: 'text', text: 'Cân bằng phương trình hóa học sau:' }],
          equationMode: 'CHEM',
        },
        answerKey: {
          equation: {
            mode: 'CHEM',
            acceptedExpressions: ['2H2 + O2 -> 2H2O'],
            requireReducedStoichiometry: true,
          },
        },
        sampleAnswer: JSON.stringify({
          type: 'EQUATION_COMPLETION',
          expression: '2H2 + O2 -> 2H2O',
        }),
      };
    case 'IMAGE_BASED':
      return {
        content: {
          promptBlocks: [{ type: 'text', text: 'Chọn vị trí chính xác trên sơ đồ thí nghiệm:' }],
          diagram: {
            kind: 'CHEMISTRY_APPARATUS',
            title: 'Sơ đồ thí nghiệm',
            hotspots: [
              { id: 'h1', label: 'Bình cầu', x: 32, y: 55, radius: 10 },
              { id: 'h2', label: 'Ống dẫn khí', x: 68, y: 40, radius: 10 },
            ],
          },
        },
        answerKey: { correctRegionIds: ['h1'] },
        sampleAnswer: JSON.stringify({ type: 'IMAGE_BASED', selectedRegionIds: ['h1'] }),
      };
    case 'GRAPH_INTERPRETATION':
      return {
        content: {
          promptBlocks: [{ type: 'text', text: 'Đọc giá trị từ đồ thị hàm số:' }],
          graphAnswerMode: 'NUMERICAL',
          diagram: {
            kind: 'COORDINATE_GRAPH',
            title: 'Đồ thị y = f(x)',
            xLabel: 'x',
            yLabel: 'y',
            xRange: [-4, 4],
            yRange: [-2, 6],
            series: [
              {
                id: 's1',
                label: 'f(x)',
                color: '#0284c7',
                points: [
                  { x: -2, y: 0 },
                  { x: 0, y: 2 },
                  { x: 2, y: 4 },
                ],
              },
            ],
          },
        },
        answerKey: { graphNumerical: { targetValue: 2, toleranceAbs: 0.1 } },
        sampleAnswer: JSON.stringify({ type: 'GRAPH_INTERPRETATION', rawValue: '2' }),
      };
    case 'SCIENTIFIC_LABELING':
      return {
        content: {
          promptBlocks: [{ type: 'text', text: 'Gắn nhãn đúng cho các bào quan:' }],
          diagram: {
            kind: 'BIOLOGY_CELL',
            title: 'Tế bào nhân thực',
            hotspots: [
              { id: 'z1', label: 'Vị trí 1', x: 35, y: 45 },
              { id: 'z2', label: 'Vị trí 2', x: 68, y: 55 },
            ],
          },
          labelChoices: [
            { id: 'lbl1', text: 'Nhân tế bào' },
            { id: 'lbl2', text: 'Ti thể' },
          ],
        },
        answerKey: { correctLabels: { z1: 'lbl1', z2: 'lbl2' } },
        sampleAnswer: JSON.stringify({
          type: 'SCIENTIFIC_LABELING',
          labels: { z1: 'lbl1', z2: 'lbl2' },
        }),
      };
    case 'SHORT_WRITTEN_ANSWER':
      return {
        content: {
          promptBlocks: [{ type: 'text', text: 'Trình bày ngắn gọn cơ chế khoa học của hiện tượng:' }],
          maxLength: 600,
          placeholder: 'Nhập câu trả lời tối thiểu 15 ký tự...',
        },
        answerKey: {
          shortAnswer: {
            acceptedAnswers: [],
            requiredKeywords: ['năng lượng hoạt hóa'],
            manualReviewWhenNoMatch: true,
          },
        },
        sampleAnswer: JSON.stringify({
          type: 'SHORT_WRITTEN_ANSWER',
          text: 'Chất xúc tác làm giảm năng lượng hoạt hóa của phản ứng.',
        }),
      };
  }
}

export function QuestionBankTab({
  subjects,
  courses,
  isAdmin,
  onFeedback,
  onDataChanged,
}: QuestionBankTabProps) {
  const [subMode, setSubMode] = useState<'bank' | 'activities' | 'reviews'>('bank');

  // Question Bank state
  const [questions, setQuestions] = useState<QuestionDTO[]>([]);
  const [loadingBank, setLoadingBank] = useState(false);
  const [filterSubjectId, setFilterSubjectId] = useState('');
  const [filterType, setFilterType] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  // Question Editor state
  const [editingQuestionId, setEditingQuestionId] = useState<string | null>(null);
  const [showEditor, setShowEditor] = useState(false);
  const [qSubjectId, setQSubjectId] = useState(subjects[0]?.id ?? '');
  const [qTopic, setQTopic] = useState('');
  const [qType, setQType] = useState<QuestionType>('MULTIPLE_CHOICE');
  const [qDifficulty, setQDifficulty] = useState<QuestionDifficulty>('BASIC');
  const [qContentJson, setQContentJson] = useState(() =>
    JSON.stringify(buildStarterTemplate('MULTIPLE_CHOICE').content, null, 2),
  );
  const [qAnswerKeyJson, setQAnswerKeyJson] = useState(() =>
    JSON.stringify(buildStarterTemplate('MULTIPLE_CHOICE').answerKey, null, 2),
  );
  const [qCorrectFeedback, setQCorrectFeedback] = useState(
    'Chính xác! Bạn đã áp dụng đúng kiến thức trọng tâm.',
  );
  const [qIncorrectFeedback, setQIncorrectFeedback] = useState(
    'Chưa chính xác. Xem lại hướng dẫn giải chi tiết bên dưới.',
  );
  const [qTags, setQTags] = useState('');
  const [qStatus, setQStatus] = useState<PublicationStatus>('DRAFT');
  const [qChangeNote, setQChangeNote] = useState('Cập nhật câu hỏi');
  const [qPartialCredit, setQPartialCredit] = useState(true);
  const [savingQuestion, setSavingQuestion] = useState(false);

  // Preview validate & Version history
  const [previewSampleAnswer, setPreviewSampleAnswer] = useState(
    buildStarterTemplate('MULTIPLE_CHOICE').sampleAnswer,
  );
  const [previewOutcome, setPreviewOutcome] = useState<string | null>(null);
  const [versionHistory, setVersionHistory] = useState<{
    topic: string;
    versions: QuestionVersionDTO[];
  } | null>(null);

  // Lesson Activity Manager state
  const [actCourseId, setActCourseId] = useState(courses[0]?.id ?? '');
  const [actUnits, setActUnits] = useState<UnitWithLessonsDTO[]>([]);
  const [actLessonId, setActLessonId] = useState('');
  const [activities, setActivities] = useState<LessonActivityDTO[]>([]);
  const [newActTitle, setNewActTitle] = useState('Luyện tập vận dụng');
  const [newActType, setNewActType] = useState<LessonActivityType>('PRACTICE');
  const [newActFeedbackMode, setNewActFeedbackMode] = useState<FeedbackMode>('IMMEDIATE');
  const [attachActivityId, setAttachActivityId] = useState('');
  const [attachQuestionId, setAttachQuestionId] = useState('');

  // Manual Review Queue state
  const [reviews, setReviews] = useState<PendingManualReviewItem[]>([]);
  const [reviewScores, setReviewScores] = useState<Record<string, string>>({});
  const [reviewComments, setReviewComments] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!qSubjectId && subjects[0]) setQSubjectId(subjects[0].id);
  }, [qSubjectId, subjects]);

  useEffect(() => {
    if (!actCourseId && courses[0]) setActCourseId(courses[0].id);
  }, [actCourseId, courses]);

  const loadQuestions = useCallback(async () => {
    setLoadingBank(true);
    try {
      const qs = new URLSearchParams();
      if (filterSubjectId) qs.set('subjectId', filterSubjectId);
      if (filterType) qs.set('questionType', filterType);
      if (filterStatus) qs.set('publicationStatus', filterStatus);
      if (searchQuery.trim()) qs.set('search', searchQuery.trim());
      qs.set('limit', '50');
      const res = await apiRequest<{ questions: QuestionDTO[] }>(
        `/api/admin/questions?${qs.toString()}`,
      );
      setQuestions(res.questions);
      if (!attachQuestionId && res.questions[0]) {
        setAttachQuestionId(res.questions[0].id);
      }
    } catch (err) {
      onFeedback({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Không thể tải ngân hàng câu hỏi.',
      });
    } finally {
      setLoadingBank(false);
    }
  }, [filterSubjectId, filterType, filterStatus, searchQuery, attachQuestionId, onFeedback]);

  const loadManualReviews = useCallback(async () => {
    try {
      const res = await apiRequest<{ reviews: PendingManualReviewItem[] }>(
        '/api/admin/manual-reviews',
      );
      setReviews(res.reviews);
    } catch {
      // ignore transient
    }
  }, []);

  const loadCourseLessons = useCallback(async () => {
    if (!actCourseId) return;
    try {
      const res = await apiRequest<{ units: UnitWithLessonsDTO[] }>(
        `/api/admin/courses/${actCourseId}/structure`,
      );
      setActUnits(res.units);
      const flat = res.units.flatMap((u) => u.lessons);
      if (flat.length > 0 && !flat.some((l) => l.id === actLessonId)) {
        setActLessonId(flat[0].id);
      }
    } catch {
      // ignore
    }
  }, [actCourseId, actLessonId]);

  const loadLessonActivities = useCallback(async () => {
    if (!actLessonId) {
      setActivities([]);
      return;
    }
    try {
      const res = await apiRequest<{ activities: LessonActivityDTO[] }>(
        `/api/admin/lessons/${actLessonId}/activities`,
      );
      setActivities(res.activities);
      if (res.activities[0] && !res.activities.some((a) => a.id === attachActivityId)) {
        setAttachActivityId(res.activities[0].id);
      }
    } catch {
      // ignore
    }
  }, [actLessonId, attachActivityId]);

  useEffect(() => {
    void loadQuestions();
    void loadManualReviews();
  }, [loadQuestions, loadManualReviews]);

  useEffect(() => {
    void loadCourseLessons();
  }, [loadCourseLessons]);

  useEffect(() => {
    void loadLessonActivities();
  }, [loadLessonActivities]);

  const subjectNameById = useMemo(
    () => new Map(subjects.map((s) => [s.id, s.name])),
    [subjects],
  );
  const flatActLessons = useMemo(() => actUnits.flatMap((u) => u.lessons), [actUnits]);

  const openCreateForm = () => {
    const starter = buildStarterTemplate('MULTIPLE_CHOICE');
    setEditingQuestionId(null);
    setQSubjectId(subjects[0]?.id ?? '');
    setQTopic('');
    setQType('MULTIPLE_CHOICE');
    setQDifficulty('BASIC');
    setQContentJson(JSON.stringify(starter.content, null, 2));
    setQAnswerKeyJson(JSON.stringify(starter.answerKey, null, 2));
    setQCorrectFeedback('Chính xác! Bạn đã áp dụng đúng kiến thức trọng tâm.');
    setQIncorrectFeedback('Chưa chính xác. Hãy xem lại hướng dẫn giải.');
    setQTags('');
    setQStatus('DRAFT');
    setQPartialCredit(false);
    setPreviewSampleAnswer(starter.sampleAnswer);
    setPreviewOutcome(null);
    setShowEditor(true);
  };

  const openEditForm = async (item: QuestionDTO) => {
    onFeedback(null);
    try {
      const detail = await apiRequest<{ question: QuestionDTO }>(
        `/api/admin/questions/${item.id}`,
      );
      const q = detail.question;
      setEditingQuestionId(q.id);
      setQSubjectId(q.subjectId);
      setQTopic(q.topic);
      setQType(q.questionType);
      setQDifficulty(q.difficulty);
      setQContentJson(JSON.stringify(q.content, null, 2));
      setQAnswerKeyJson(JSON.stringify(q.answerKey ?? {}, null, 2));
      setQCorrectFeedback(q.explanation?.correctFeedback ?? 'Chính xác!');
      setQIncorrectFeedback(q.explanation?.incorrectFeedback ?? 'Chưa chính xác.');
      setQTags(q.tags.join(', '));
      setQStatus(q.publicationStatus);
      setQPartialCredit(q.gradingRule.partialCreditEnabled);
      setQChangeNote('Cập nhật nội dung câu hỏi');
      setPreviewSampleAnswer(buildStarterTemplate(q.questionType).sampleAnswer);
      setPreviewOutcome(null);
      setShowEditor(true);
    } catch (err) {
      onFeedback({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Không thể mở chi tiết câu hỏi.',
      });
    }
  };

  const handleSaveQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    onFeedback(null);
    setSavingQuestion(true);
    try {
      const parsedContent = JSON.parse(qContentJson) as QuestionContentPayload;
      const parsedAnswerKey = JSON.parse(qAnswerKeyJson) as QuestionAnswerKey;
      const defaultRule = QUESTION_TYPE_REGISTRY[qType].defaultGradingRule;
      const explanation: QuestionExplanationDTO = {
        correctFeedback: qCorrectFeedback.trim() || 'Chính xác!',
        incorrectFeedback: qIncorrectFeedback.trim() || 'Chưa chính xác.',
        detailedSteps: [],
        scientificReference: '',
        relatedConcepts: [],
        reviewRecommendation: '',
      };
      const payload = {
        subjectId: qSubjectId,
        topic: qTopic.trim(),
        difficulty: qDifficulty,
        questionType: qType,
        publicationStatus: isAdmin ? qStatus : qStatus === 'REVIEW' ? 'REVIEW' : 'DRAFT',
        tags: qTags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
        content: parsedContent,
        answerKey: parsedAnswerKey,
        gradingRule: {
          ...DEFAULT_GRADING_RULE,
          ...defaultRule,
          partialCreditEnabled: qPartialCredit,
        },
        explanation,
        changeNote: qChangeNote.trim() || 'Cập nhật câu hỏi',
      };

      if (editingQuestionId) {
        await apiRequest(`/api/admin/questions/${editingQuestionId}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        onFeedback({
          type: 'success',
          text: 'Đã lưu phiên bản câu hỏi mới (các phiên làm bài cũ giữ nguyên phiên bản đã ghim).',
        });
      } else {
        await apiRequest('/api/admin/questions', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        onFeedback({ type: 'success', text: 'Đã tạo câu hỏi mới trong ngân hàng câu hỏi.' });
      }
      setShowEditor(false);
      await loadQuestions();
      await onDataChanged();
    } catch (err) {
      onFeedback({
        type: 'error',
        text:
          err instanceof ApiClientError
            ? err.message
            : err instanceof Error
              ? `Lỗi biểu mẫu hoặc JSON: ${err.message}`
              : 'Không thể lưu câu hỏi.',
      });
    } finally {
      setSavingQuestion(false);
    }
  };

  const handlePreviewValidate = async (questionId: string) => {
    setPreviewOutcome(null);
    try {
      const parsedAnswer = JSON.parse(previewSampleAnswer);
      const res = await apiRequest<{
        outcome: {
          isCorrect: boolean;
          partialRatio: number;
          diagnosticMessage: string;
        };
        score: { awardedScore: number; maxScore: number };
      }>(`/api/admin/questions/${questionId}/preview-validate`, {
        method: 'POST',
        body: JSON.stringify({ answer: parsedAnswer }),
      });
      setPreviewOutcome(
        `Kết quả chấm thử: ${res.score.awardedScore}/${res.score.maxScore} điểm (${Math.round(res.outcome.partialRatio * 100)}%) · ${res.outcome.diagnosticMessage}`,
      );
    } catch (err) {
      setPreviewOutcome(
        err instanceof ApiClientError
          ? err.message
          : 'JSON đáp án mẫu không đúng cấu trúc của loại câu hỏi.',
      );
    }
  };

  const handleTransitionQuestion = async (
    id: string,
    targetStatus: PublicationStatus,
    label: string,
  ) => {
    onFeedback(null);
    try {
      await apiRequest(`/api/admin/questions/${id}/publication`, {
        method: 'POST',
        body: JSON.stringify({ targetStatus }),
      });
      onFeedback({
        type: 'success',
        text: `Đã chuyển câu hỏi "${label}" -> ${PUBLICATION_STATUS_LABELS[targetStatus]}.`,
      });
      await loadQuestions();
    } catch (err) {
      onFeedback({
        type: 'error',
        text:
          err instanceof ApiClientError
            ? err.message
            : 'Không thể cập nhật trạng thái câu hỏi.',
      });
    }
  };

  const handleLoadVersions = async (item: QuestionDTO) => {
    try {
      const res = await apiRequest<{ versions: QuestionVersionDTO[] }>(
        `/api/admin/questions/${item.id}`,
      );
      setVersionHistory({ topic: item.topic, versions: res.versions });
    } catch (err) {
      onFeedback({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Không thể tải lịch sử phiên bản.',
      });
    }
  };

  const handleCreateActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actLessonId) return;
    onFeedback(null);
    try {
      await apiRequest('/api/admin/lesson-activities', {
        method: 'POST',
        body: JSON.stringify({
          lessonId: actLessonId,
          title: newActTitle.trim(),
          activityType: newActType,
          feedbackMode: newActFeedbackMode,
          instructions: [],
          sortOrder: activities.length + 1,
          estimatedMinutes: 10,
          publicationStatus: isAdmin ? 'PUBLISHED' : 'DRAFT',
        }),
      });
      onFeedback({ type: 'success', text: 'Đã tạo hoạt động tương tác mới cho bài học.' });
      await loadLessonActivities();
    } catch (err) {
      onFeedback({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Không thể tạo hoạt động.',
      });
    }
  };

  const handleAttachQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!attachActivityId || !attachQuestionId) return;
    onFeedback(null);
    try {
      const targetAct = activities.find((a) => a.id === attachActivityId);
      await apiRequest(`/api/admin/lesson-activities/${attachActivityId}/questions`, {
        method: 'POST',
        body: JSON.stringify({
          questionId: attachQuestionId,
          sortOrder: (targetAct?.questions?.length ?? 0) + 1,
          isRequired: true,
        }),
      });
      onFeedback({ type: 'success', text: 'Đã gắn câu hỏi vào hoạt động bài học.' });
      await loadLessonActivities();
    } catch (err) {
      onFeedback({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Không thể gắn câu hỏi.',
      });
    }
  };

  const handleDetachQuestion = async (activityQuestionId: string) => {
    onFeedback(null);
    try {
      await apiRequest(`/api/admin/activity-questions/${activityQuestionId}`, {
        method: 'DELETE',
      });
      onFeedback({ type: 'success', text: 'Đã gỡ câu hỏi khỏi hoạt động.' });
      await loadLessonActivities();
    } catch (err) {
      onFeedback({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Không thể gỡ câu hỏi.',
      });
    }
  };

  const handlePublishActivity = async (activityId: string, status: PublicationStatus) => {
    onFeedback(null);
    try {
      await apiRequest(`/api/admin/lesson-activities/${activityId}/publication`, {
        method: 'POST',
        body: JSON.stringify({ targetStatus: status }),
      });
      onFeedback({
        type: 'success',
        text: `Đã chuyển hoạt động -> ${PUBLICATION_STATUS_LABELS[status]}.`,
      });
      await loadLessonActivities();
    } catch (err) {
      onFeedback({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Không thể cập nhật hoạt động.',
      });
    }
  };

  const handleSubmitManualGrade = async (item: PendingManualReviewItem) => {
    const rawScore = reviewScores[item.gradingResultId] ?? String(item.maxScore);
    const awardedScore = Number(rawScore);
    if (!Number.isFinite(awardedScore) || awardedScore < 0 || awardedScore > item.maxScore) {
      onFeedback({
        type: 'error',
        text: `Điểm chấm phải nằm trong khoảng 0 đến ${item.maxScore}.`,
      });
      return;
    }
    onFeedback(null);
    try {
      await apiRequest(`/api/admin/manual-reviews/${item.gradingResultId}`, {
        method: 'POST',
        body: JSON.stringify({
          awardedScore,
          teacherComment: reviewComments[item.gradingResultId] ?? 'Đã chấm bài tự luận.',
        }),
      });
      onFeedback({
        type: 'success',
        text: `Đã lưu điểm (${awardedScore}/${item.maxScore}) và tự động cập nhật tiến độ P2 của học sinh.`,
      });
      await loadManualReviews();
      await onDataChanged();
    } catch (err) {
      onFeedback({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Không thể lưu điểm chấm tự luận.',
      });
    }
  };

  let parsedPreviewBlocks: ScienceBlock[] = [];
  try {
    const candidate = JSON.parse(qContentJson) as QuestionContentPayload;
    if (Array.isArray(candidate?.promptBlocks)) {
      parsedPreviewBlocks = candidate.promptBlocks;
    }
  } catch {
    parsedPreviewBlocks = [];
  }

  const getQuestionSnippet = (q: QuestionDTO) => {
    const firstText = q.content.promptBlocks.find((b) => b.type === 'text');
    if (firstText && firstText.type === 'text') return firstText.text;
    return q.topic;
  };

  return (
    <div className="space-y-6">
      {/* Sub-navigation bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
        <div className="inline-flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => setSubMode('bank')}
            className={`inline-flex min-h-9 items-center gap-2 rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer ${
              subMode === 'bank'
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-white'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            Ngân hàng câu hỏi ({questions.length})
          </button>
          <button
            type="button"
            onClick={() => setSubMode('activities')}
            className={`inline-flex min-h-9 items-center gap-2 rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer ${
              subMode === 'activities'
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-white'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            Hoạt động bài học
          </button>
          <button
            type="button"
            onClick={() => setSubMode('reviews')}
            className={`inline-flex min-h-9 items-center gap-2 rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer ${
              subMode === 'reviews'
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-white'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <ClipboardCheck className="h-3.5 w-3.5" />
            Chấm bài tự luận ({reviews.length})
          </button>
        </div>

        {subMode === 'bank' && (
          <Button size="sm" onClick={openCreateForm}>
            <Plus className="h-4 w-4" />
            Tạo câu hỏi mới
          </Button>
        )}
      </div>

      {/* Mode 1: Question Bank */}
      {subMode === 'bank' && (
        <div className="space-y-6">
          {showEditor && (
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <CardTitle className="text-base">
                      {editingQuestionId
                        ? 'Chỉnh sửa câu hỏi (Sinh phiên bản bất biến mới)'
                        : 'Biên soạn câu hỏi khoa học mới'}
                    </CardTitle>
                    <CardDescription>
                      Hỗ trợ 12 dạng câu hỏi, công thức KaTeX an toàn và đáp án tách riêng.
                    </CardDescription>
                  </div>
                  <Button variant="outline" size="sm" onClick={() => setShowEditor(false)}>
                    Đóng biểu mẫu
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSaveQuestion} className="space-y-4">
                  <div className="grid gap-3 sm:grid-cols-4">
                    <div className="space-y-1">
                      <Label>Môn học</Label>
                      <select
                        value={qSubjectId}
                        onChange={(e) => setQSubjectId(e.target.value)}
                        className="flex min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
                      >
                        {subjects.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <Label>Loại câu hỏi (12 dạng)</Label>
                      <select
                        value={qType}
                        disabled={Boolean(editingQuestionId)}
                        onChange={(e) => {
                          const next = e.target.value as QuestionType;
                          setQType(next);
                          if (!editingQuestionId) {
                            const starter = buildStarterTemplate(next);
                            setQContentJson(JSON.stringify(starter.content, null, 2));
                            setQAnswerKeyJson(JSON.stringify(starter.answerKey, null, 2));
                            setPreviewSampleAnswer(starter.sampleAnswer);
                            setQPartialCredit(
                              QUESTION_TYPE_REGISTRY[next].supportsPartialCredit,
                            );
                          }
                        }}
                        className="flex min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
                      >
                        {QUESTION_TYPES.map((qt) => (
                          <option key={qt} value={qt}>
                            {QUESTION_TYPE_REGISTRY[qt].label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <Label>Mức độ nhận thức</Label>
                      <select
                        value={qDifficulty}
                        onChange={(e) => setQDifficulty(e.target.value as QuestionDifficulty)}
                        className="flex min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
                      >
                        {QUESTION_DIFFICULTIES.map((d) => (
                          <option key={d} value={d}>
                            {QUESTION_DIFFICULTY_LABELS[d]}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <Label>Trạng thái</Label>
                      <select
                        value={qStatus}
                        onChange={(e) => setQStatus(e.target.value as PublicationStatus)}
                        className="flex min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
                      >
                        <option value="DRAFT">Bản nháp (DRAFT)</option>
                        <option value="REVIEW">Chờ duyệt (REVIEW)</option>
                        {isAdmin && <option value="PUBLISHED">Đã xuất bản (PUBLISHED)</option>}
                      </select>
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label>Chủ đề / Chuyên đề</Label>
                      <Input
                        required
                        value={qTopic}
                        onChange={(e) => setQTopic(e.target.value)}
                        placeholder="Ví dụ: Cấu tạo nguyên tử & liên kết hóa học"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>Thẻ phân loại (cách nhau bởi dấu phẩy)</Label>
                      <Input
                        value={qTags}
                        onChange={(e) => setQTags(e.target.value)}
                        placeholder="hoa-10, chuong-1"
                      />
                    </div>
                  </div>

                  <div className="grid gap-4 lg:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label>Nội dung câu hỏi (QuestionContentPayload JSON)</Label>
                      <textarea
                        required
                        rows={11}
                        value={qContentJson}
                        onChange={(e) => setQContentJson(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
                      />
                    </div>
                    <div className="space-y-3">
                      <div className="space-y-1.5">
                        <Label>Đáp án chuẩn (QuestionAnswerKey JSON - bí mật)</Label>
                        <textarea
                          required
                          rows={6}
                          value={qAnswerKeyJson}
                          onChange={(e) => setQAnswerKeyJson(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
                        />
                      </div>
                      {parsedPreviewBlocks.length > 0 && (
                        <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                            Xem trước hiển thị khoa học
                          </p>
                          <ScienceContentRenderer blocks={parsedPreviewBlocks} />
                        </div>
                      )}
                      <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={qPartialCredit}
                          onChange={(e) => setQPartialCredit(e.target.checked)}
                        />
                        Cho phép chấm điểm từng phần (Partial Credit)
                      </label>
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-3">
                    <div className="space-y-1.5">
                      <Label>Phản hồi khi đúng</Label>
                      <Input
                        value={qCorrectFeedback}
                        onChange={(e) => setQCorrectFeedback(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Phản hồi khi sai</Label>
                      <Input
                        value={qIncorrectFeedback}
                        onChange={(e) => setQIncorrectFeedback(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Ghi chú phiên bản</Label>
                      <Input
                        value={qChangeNote}
                        onChange={(e) => setQChangeNote(e.target.value)}
                      />
                    </div>
                  </div>

                  {editingQuestionId && (
                    <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/50">
                      <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                        Kiểm thử bộ chấm câu hỏi (Preview Validation)
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <Input
                          value={previewSampleAnswer}
                          onChange={(e) => setPreviewSampleAnswer(e.target.value)}
                          className="flex-1 font-mono text-xs"
                        />
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => void handlePreviewValidate(editingQuestionId)}
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Chấm thử
                        </Button>
                      </div>
                      {previewOutcome && (
                        <p className="text-xs font-medium text-sky-700 dark:text-cyan-300">
                          {previewOutcome}
                        </p>
                      )}
                    </div>
                  )}

                  <div className="flex justify-end gap-2">
                    <Button type="button" variant="outline" onClick={() => setShowEditor(false)}>
                      Hủy
                    </Button>
                    <Button type="submit" disabled={savingQuestion}>
                      {savingQuestion
                        ? 'Đang lưu...'
                        : editingQuestionId
                          ? 'Lưu phiên bản mới'
                          : 'Tạo câu hỏi'}
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          )}

          {/* Version History Card */}
          {versionHistory && (
            <Card>
              <CardHeader className="flex flex-row items-center justify-between gap-4">
                <div>
                  <CardTitle className="text-sm">
                    Lịch sử phiên bản bất biến ({versionHistory.versions.length})
                  </CardTitle>
                  <CardDescription>{versionHistory.topic}</CardDescription>
                </div>
                <Button size="sm" variant="outline" onClick={() => setVersionHistory(null)}>
                  Đóng
                </Button>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                {versionHistory.versions.map((ver) => (
                  <div
                    key={ver.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-800"
                  >
                    <div>
                      <span className="font-mono font-semibold">v{ver.versionNumber}</span>
                      <span className="text-slate-500"> · {ver.changeNote || 'Không ghi chú'}</span>
                    </div>
                    <span className="font-mono text-slate-500">
                      {new Date(ver.createdAt).toLocaleString('vi-VN')}
                    </span>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          {/* Filters */}
          <Card>
            <CardContent className="grid gap-3 p-4 sm:grid-cols-4">
              <div className="relative">
                <Search className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-slate-400" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tìm chủ đề hoặc nội dung..."
                  className="pl-9"
                />
              </div>
              <select
                value={filterSubjectId}
                onChange={(e) => setFilterSubjectId(e.target.value)}
                className="flex min-h-10 rounded-lg border border-slate-300 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="">Tất cả môn học</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <select
                value={filterType}
                onChange={(e) => setFilterType(e.target.value)}
                className="flex min-h-10 rounded-lg border border-slate-300 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="">Tất cả 12 dạng câu hỏi</option>
                {QUESTION_TYPES.map((qt) => (
                  <option key={qt} value={qt}>
                    {QUESTION_TYPE_REGISTRY[qt].label}
                  </option>
                ))}
              </select>
              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="flex min-h-10 rounded-lg border border-slate-300 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="">Mọi trạng thái</option>
                <option value="DRAFT">Bản nháp (DRAFT)</option>
                <option value="REVIEW">Chờ duyệt (REVIEW)</option>
                <option value="PUBLISHED">Đã xuất bản (PUBLISHED)</option>
                <option value="ARCHIVED">Đã lưu trữ (ARCHIVED)</option>
              </select>
            </CardContent>
          </Card>

          {/* Question List Table */}
          <Card>
            <CardContent className="overflow-x-auto p-0">
              {loadingBank ? (
                <div className="p-6 text-center text-sm text-slate-500">Đang tải câu hỏi...</div>
              ) : questions.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  Không tìm thấy câu hỏi phù hợp với bộ lọc hiện tại.
                </div>
              ) : (
                <table className="w-full text-left text-sm">
                  <thead className="border-y border-slate-200 bg-slate-50 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400">
                    <tr>
                      <th className="px-5 py-3 font-medium">Câu hỏi &amp; Chuyên đề</th>
                      <th className="px-4 py-3 font-medium">Môn / Dạng</th>
                      <th className="px-4 py-3 font-medium">Phiên bản</th>
                      <th className="px-4 py-3 font-medium">Trạng thái</th>
                      <th className="px-5 py-3 text-right font-medium">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {questions.map((item) => (
                      <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-slate-900/40">
                        <td className="max-w-md px-5 py-3">
                          <p className="line-clamp-2 font-medium text-slate-900 dark:text-slate-100">
                            {getQuestionSnippet(item)}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-500">
                            {item.topic} · {QUESTION_DIFFICULTY_LABELS[item.difficulty]}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-400">
                          <p className="font-medium text-slate-800 dark:text-slate-200">
                            {item.subjectName ?? subjectNameById.get(item.subjectId) ?? item.subjectId}
                          </p>
                          <p>{QUESTION_TYPE_REGISTRY[item.questionType].label}</p>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-600 dark:text-slate-400">
                          v{item.currentVersion}
                        </td>
                        <td className="px-4 py-3 text-xs">
                          {PUBLICATION_STATUS_LABELS[item.publicationStatus]}
                        </td>
                        <td className="px-5 py-3 text-right">
                          <div className="inline-flex flex-wrap justify-end gap-1.5">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => void openEditForm(item)}
                            >
                              Sửa
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => void handleLoadVersions(item)}
                            >
                              <History className="h-3.5 w-3.5" />
                            </Button>
                            {item.publicationStatus === 'DRAFT' && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  void handleTransitionQuestion(item.id, 'REVIEW', item.topic)
                                }
                              >
                                Gửi duyệt
                              </Button>
                            )}
                            {isAdmin && item.publicationStatus !== 'PUBLISHED' && (
                              <Button
                                size="sm"
                                onClick={() =>
                                  void handleTransitionQuestion(item.id, 'PUBLISHED', item.topic)
                                }
                              >
                                Xuất bản
                              </Button>
                            )}
                            {isAdmin && item.publicationStatus === 'PUBLISHED' && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  void handleTransitionQuestion(item.id, 'ARCHIVED', item.topic)
                                }
                              >
                                Lưu trữ
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Mode 2: Lesson Activities & Question Binding */}
      {subMode === 'activities' && (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Cấu hình hoạt động tương tác cho bài học</CardTitle>
              <CardDescription>
                Chọn bài học, tạo hoạt động luyện tập (chấm ngay) hoặc kiểm tra (chấm sau khi nộp)
                và gắn câu hỏi từ ngân hàng.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>Khóa học</Label>
                  <select
                    value={actCourseId}
                    onChange={(e) => setActCourseId(e.target.value)}
                    className="flex min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                  >
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.title}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label>Bài học</Label>
                  <select
                    value={actLessonId}
                    onChange={(e) => setActLessonId(e.target.value)}
                    className="flex min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                  >
                    {flatActLessons.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <form
                  onSubmit={handleCreateActivity}
                  className="space-y-3 rounded-lg border border-slate-200 p-4 dark:border-slate-800"
                >
                  <h3 className="font-display text-sm font-semibold">Tạo hoạt động mới</h3>
                  <Input
                    required
                    value={newActTitle}
                    onChange={(e) => setNewActTitle(e.target.value)}
                    placeholder="Tên hoạt động..."
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={newActType}
                      onChange={(e) => {
                        const t = e.target.value as LessonActivityType;
                        setNewActType(t);
                        setNewActFeedbackMode(t === 'CHECKPOINT' ? 'POST_SUBMIT' : 'IMMEDIATE');
                      }}
                      className="flex min-h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                    >
                      <option value="PRACTICE">Luyện tập (PRACTICE)</option>
                      <option value="CHECKPOINT">Kiểm tra (CHECKPOINT)</option>
                      <option value="WARMUP">Khởi động (WARMUP)</option>
                      <option value="CONCEPT">Khám phá (CONCEPT)</option>
                      <option value="SUMMARY">Tổng kết (SUMMARY)</option>
                    </select>
                    <select
                      value={newActFeedbackMode}
                      onChange={(e) => setNewActFeedbackMode(e.target.value as FeedbackMode)}
                      className="flex min-h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                    >
                      <option value="IMMEDIATE">Chấm ngay từng câu</option>
                      <option value="POST_SUBMIT">Chấm sau khi nộp toàn bài</option>
                    </select>
                  </div>
                  <Button type="submit" size="sm" disabled={!actLessonId}>
                    <Plus className="h-3.5 w-3.5" />
                    Tạo hoạt động
                  </Button>
                </form>

                <form
                  onSubmit={handleAttachQuestion}
                  className="space-y-3 rounded-lg border border-slate-200 p-4 dark:border-slate-800"
                >
                  <h3 className="font-display text-sm font-semibold">
                    Gắn câu hỏi vào hoạt động
                  </h3>
                  <select
                    value={attachActivityId}
                    onChange={(e) => setAttachActivityId(e.target.value)}
                    className="flex min-h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                  >
                    {activities.length === 0 ? (
                      <option value="">-- Chưa có hoạt động --</option>
                    ) : (
                      activities.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.title} ({a.questions?.length ?? 0} câu)
                        </option>
                      ))
                    )}
                  </select>
                  <select
                    value={attachQuestionId}
                    onChange={(e) => setAttachQuestionId(e.target.value)}
                    className="flex min-h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                  >
                    {questions.map((q) => (
                      <option key={q.id} value={q.id}>
                        [{QUESTION_TYPE_REGISTRY[q.questionType].label}] {getQuestionSnippet(q)}
                      </option>
                    ))}
                  </select>
                  <Button
                    type="submit"
                    size="sm"
                    disabled={!attachActivityId || !attachQuestionId}
                  >
                    Gắn câu hỏi vào hoạt động
                  </Button>
                </form>
              </div>
            </CardContent>
          </Card>

          <div className="space-y-4">
            {activities.map((act) => (
              <Card key={act.id}>
                <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
                  <div>
                    <CardTitle className="text-sm">{act.title}</CardTitle>
                    <CardDescription className="text-xs">
                      {act.activityType} ·{' '}
                      {act.feedbackMode === 'IMMEDIATE'
                        ? 'Phản hồi tức thì'
                        : 'Chấm sau khi nộp'} ·{' '}
                      {PUBLICATION_STATUS_LABELS[act.publicationStatus]} ·{' '}
                      {act.questions?.length ?? 0} câu hỏi
                    </CardDescription>
                  </div>
                  <div className="flex gap-2">
                    {act.publicationStatus === 'DRAFT' && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => void handlePublishActivity(act.id, 'REVIEW')}
                      >
                        Gửi duyệt
                      </Button>
                    )}
                    {isAdmin && act.publicationStatus !== 'PUBLISHED' && (
                      <Button
                        size="sm"
                        onClick={() => void handlePublishActivity(act.id, 'PUBLISHED')}
                      >
                        Xuất bản
                      </Button>
                    )}
                  </div>
                </CardHeader>
                <CardContent className="space-y-2">
                  {!act.questions || act.questions.length === 0 ? (
                    <p className="text-xs text-slate-500">Chưa gắn câu hỏi nào.</p>
                  ) : (
                    act.questions.map((aq, idx) => (
                      <div
                        key={aq.activityQuestionId}
                        className="flex items-center justify-between gap-3 rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-900/40"
                      >
                        <div className="min-w-0">
                          <span className="font-mono text-slate-500">
                            0{idx + 1} · {aq.question.gradingRule.maxScore}đ ·{' '}
                          </span>
                          <span className="font-medium text-slate-900 dark:text-slate-100">
                            {getQuestionSnippet(aq.question)}
                          </span>
                        </div>
                        <button
                          type="button"
                          aria-label="Gỡ câu hỏi"
                          onClick={() => void handleDetachQuestion(aq.activityQuestionId)}
                          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded border border-slate-200 text-slate-500 hover:text-red-600 dark:border-slate-700 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* Mode 3: Manual Review Grading Queue */}
      {subMode === 'reviews' && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Hàng đợi chấm bài tự luận ({reviews.length})
            </CardTitle>
            <CardDescription>
              Những câu trả lời tự luận cần giáo viên kiểm tra thủ công theo rubric. Sau khi chấm,
              điểm số và trạng thái P2 của học sinh được cập nhật tự động.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {reviews.length === 0 ? (
              <div className="flex flex-col items-center gap-2 py-8 text-center text-sm text-slate-500">
                <CheckCircle2 className="h-8 w-8 text-emerald-500" />
                Hiện không có bài tự luận nào đang chờ chấm thủ công.
              </div>
            ) : (
              reviews.map((item) => (
                <div
                  key={item.gradingResultId}
                  className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-800"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                    <span>
                      <strong className="text-slate-900 dark:text-slate-100">
                        {item.studentName}
                      </strong>{' '}
                      ({item.studentEmail}) · {item.lessonTitle}
                    </span>
                    <span className="font-mono tabular-nums">
                      Tối đa {item.maxScore} điểm · Nộp lúc{' '}
                      {new Date(item.gradedAt).toLocaleString('vi-VN')}
                    </span>
                  </div>

                  <ScienceContentRenderer blocks={item.promptBlocks} />

                  {item.rubricCriteria.length > 0 && (
                    <div className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600 dark:bg-slate-900 dark:text-slate-300">
                      <p className="font-semibold">Tiêu chí chấm:</p>
                      <ul className="mt-1 space-y-0.5">
                        {item.rubricCriteria.map((rc) => (
                          <li key={rc.id}>
                            • {rc.label} ({rc.points}đ)
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="rounded-lg border border-slate-200 bg-white p-3 text-sm text-slate-800 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200">
                    <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      Bài làm của học sinh
                    </p>
                    <p className="whitespace-pre-wrap">{item.studentAnswerText || '(Trống)'}</p>
                  </div>

                  <div className="flex flex-wrap items-end gap-3">
                    <div className="w-32 space-y-1">
                      <Label>Điểm (0–{item.maxScore})</Label>
                      <Input
                        type="number"
                        min={0}
                        max={item.maxScore}
                        step="0.5"
                        value={reviewScores[item.gradingResultId] ?? String(item.maxScore)}
                        onChange={(e) =>
                          setReviewScores((prev) => ({
                            ...prev,
                            [item.gradingResultId]: e.target.value,
                          }))
                        }
                      />
                    </div>
                    <div className="min-w-[220px] flex-1 space-y-1">
                      <Label>Nhận xét của giáo viên</Label>
                      <Input
                        value={reviewComments[item.gradingResultId] ?? ''}
                        onChange={(e) =>
                          setReviewComments((prev) => ({
                            ...prev,
                            [item.gradingResultId]: e.target.value,
                          }))
                        }
                        placeholder="Ghi chú cụ thể về lập luận khoa học..."
                      />
                    </div>
                    <Button size="sm" onClick={() => void handleSubmitManualGrade(item)}>
                      Lưu điểm chấm
                    </Button>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
