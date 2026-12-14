import type {
  FeedbackMode,
  GradingRuleDTO,
  LessonActivityType,
  QuestionContentPayload,
  QuestionDifficulty,
  QuestionType,
  StudentAnswerPayload,
} from './types.ts';

export const QUESTION_TYPES: readonly QuestionType[] = [
  'MULTIPLE_CHOICE',
  'MULTIPLE_SELECT',
  'FILL_IN_THE_BLANK',
  'MATCHING_PAIRS',
  'ORDERING',
  'DRAG_AND_DROP',
  'NUMERICAL_CALCULATION',
  'EQUATION_COMPLETION',
  'IMAGE_BASED',
  'GRAPH_INTERPRETATION',
  'SCIENTIFIC_LABELING',
  'SHORT_WRITTEN_ANSWER',
] as const;

export const QUESTION_DIFFICULTIES: readonly QuestionDifficulty[] = [
  'BASIC',
  'APPLICATION',
  'ADVANCED_APPLICATION',
  'OLYMPIAD',
  'SPECIALIZED',
] as const;

export const LESSON_ACTIVITY_TYPES: readonly LessonActivityType[] = [
  'WARMUP',
  'CONCEPT',
  'PRACTICE',
  'CHECKPOINT',
  'SUMMARY',
] as const;

export const FEEDBACK_MODES: readonly FeedbackMode[] = ['IMMEDIATE', 'POST_SUBMIT'] as const;

export interface QuestionTypeDefinition {
  type: QuestionType;
  label: string;
  shortDescription: string;
  supportsPartialCredit: boolean;
  supportsManualReview: boolean;
  defaultGradingRule: GradingRuleDTO;
}

export const DEFAULT_GRADING_RULE: GradingRuleDTO = {
  maxScore: 10,
  weight: 1,
  partialCreditEnabled: false,
  toleranceAbs: 0.01,
  toleranceRel: 0.02,
  significantFigures: null,
  unitRequired: false,
  acceptedUnit: null,
  caseSensitive: false,
  trimWhitespace: true,
  rubricCriteria: [],
};

export const QUESTION_TYPE_REGISTRY: Record<QuestionType, QuestionTypeDefinition> = {
  MULTIPLE_CHOICE: {
    type: 'MULTIPLE_CHOICE',
    label: 'Trắc nghiệm 1 đáp án',
    shortDescription: 'Chọn một phương án đúng nhất từ danh sách lựa chọn.',
    supportsPartialCredit: false,
    supportsManualReview: false,
    defaultGradingRule: { ...DEFAULT_GRADING_RULE },
  },
  MULTIPLE_SELECT: {
    type: 'MULTIPLE_SELECT',
    label: 'Chọn nhiều đáp án',
    shortDescription: 'Chọn tất cả các phương án đúng; hỗ trợ tính điểm từng phần.',
    supportsPartialCredit: true,
    supportsManualReview: false,
    defaultGradingRule: { ...DEFAULT_GRADING_RULE, partialCreditEnabled: true },
  },
  FILL_IN_THE_BLANK: {
    type: 'FILL_IN_THE_BLANK',
    label: 'Điền vào chỗ trống',
    shortDescription: 'Điền thuật ngữ, giá trị hoặc công thức vào các ô trống.',
    supportsPartialCredit: true,
    supportsManualReview: false,
    defaultGradingRule: { ...DEFAULT_GRADING_RULE, partialCreditEnabled: true },
  },
  MATCHING_PAIRS: {
    type: 'MATCHING_PAIRS',
    label: 'Ghép cặp tương ứng',
    shortDescription: 'Nối các khái niệm, công thức hoặc đại lượng tương ứng giữa hai cột.',
    supportsPartialCredit: true,
    supportsManualReview: false,
    defaultGradingRule: { ...DEFAULT_GRADING_RULE, partialCreditEnabled: true },
  },
  ORDERING: {
    type: 'ORDERING',
    label: 'Sắp xếp thứ tự',
    shortDescription: 'Sắp xếp các bước thí nghiệm, phản ứng hoặc quy trình theo đúng trình tự.',
    supportsPartialCredit: true,
    supportsManualReview: false,
    defaultGradingRule: { ...DEFAULT_GRADING_RULE, partialCreditEnabled: true },
  },
  DRAG_AND_DROP: {
    type: 'DRAG_AND_DROP',
    label: 'Kéo thả phân loại',
    shortDescription: 'Phân loại các phần tử vào nhóm hoặc vùng chức năng phù hợp.',
    supportsPartialCredit: true,
    supportsManualReview: false,
    defaultGradingRule: { ...DEFAULT_GRADING_RULE, partialCreditEnabled: true },
  },
  NUMERICAL_CALCULATION: {
    type: 'NUMERICAL_CALCULATION',
    label: 'Tính toán số học & đơn vị',
    shortDescription: 'Nhập kết quả số (thập phân/phân số) kèm đơn vị, sai số và chữ số có nghĩa.',
    supportsPartialCredit: true,
    supportsManualReview: false,
    defaultGradingRule: { ...DEFAULT_GRADING_RULE, toleranceAbs: 0.01, toleranceRel: 0.02 },
  },
  EQUATION_COMPLETION: {
    type: 'EQUATION_COMPLETION',
    label: 'Hoàn thiện phương trình',
    shortDescription: 'Kiểm tra biểu thức toán học tương đương hoặc cân bằng hóa học.',
    supportsPartialCredit: false,
    supportsManualReview: false,
    defaultGradingRule: { ...DEFAULT_GRADING_RULE },
  },
  IMAGE_BASED: {
    type: 'IMAGE_BASED',
    label: 'Câu hỏi trên hình minh họa',
    shortDescription: 'Chọn vùng tương tác chính xác trên sơ đồ thí nghiệm hoặc cấu trúc.',
    supportsPartialCredit: true,
    supportsManualReview: false,
    defaultGradingRule: { ...DEFAULT_GRADING_RULE },
  },
  GRAPH_INTERPRETATION: {
    type: 'GRAPH_INTERPRETATION',
    label: 'Đọc & phân tích đồ thị',
    shortDescription: 'Phân tích đồ thị tọa độ để xác định giá trị, tọa độ hoặc nhận định.',
    supportsPartialCredit: false,
    supportsManualReview: false,
    defaultGradingRule: { ...DEFAULT_GRADING_RULE },
  },
  SCIENTIFIC_LABELING: {
    type: 'SCIENTIFIC_LABELING',
    label: 'Gắn nhãn sơ đồ khoa học',
    shortDescription: 'Gắn đúng tên gọi khoa học cho từng vị trí đánh dấu trên sơ đồ.',
    supportsPartialCredit: true,
    supportsManualReview: false,
    defaultGradingRule: { ...DEFAULT_GRADING_RULE, partialCreditEnabled: true },
  },
  SHORT_WRITTEN_ANSWER: {
    type: 'SHORT_WRITTEN_ANSWER',
    label: 'Trả lời ngắn tự luận',
    shortDescription: 'Đối chiếu từ khóa khoa học hoặc chuyển sang hàng đợi giáo viên chấm.',
    supportsPartialCredit: true,
    supportsManualReview: true,
    defaultGradingRule: { ...DEFAULT_GRADING_RULE, partialCreditEnabled: true },
  },
};

export const QUESTION_DIFFICULTY_LABELS: Record<QuestionDifficulty, string> = {
  BASIC: 'Cơ bản',
  APPLICATION: 'Vận dụng',
  ADVANCED_APPLICATION: 'Vận dụng cao',
  OLYMPIAD: 'Chuyên / Olympiad',
  SPECIALIZED: 'Chuyên sâu',
};

export function validateStudentAnswerShape(
  expectedType: QuestionType,
  content: QuestionContentPayload,
  answer: StudentAnswerPayload,
): { ok: boolean; message?: string } {
  if (!answer || answer.type !== expectedType) {
    return {
      ok: false,
      message: `Định dạng câu trả lời không khớp loại câu hỏi ${expectedType}.`,
    };
  }

  switch (answer.type) {
    case 'MULTIPLE_CHOICE': {
      if (!answer.selectedOptionId?.trim()) {
        return { ok: false, message: 'Vui lòng chọn một phương án.' };
      }
      const allowed = new Set((content.options ?? []).map((o) => o.id));
      if (allowed.size > 0 && !allowed.has(answer.selectedOptionId)) {
        return { ok: false, message: 'Phương án được chọn không thuộc câu hỏi này.' };
      }
      return { ok: true };
    }
    case 'MULTIPLE_SELECT': {
      if (!Array.isArray(answer.selectedOptionIds) || answer.selectedOptionIds.length === 0) {
        return { ok: false, message: 'Vui lòng chọn ít nhất một phương án.' };
      }
      const allowed = new Set((content.options ?? []).map((o) => o.id));
      if (allowed.size > 0 && answer.selectedOptionIds.some((id) => !allowed.has(id))) {
        return { ok: false, message: 'Có lựa chọn không hợp lệ trong câu trả lời.' };
      }
      return { ok: true };
    }
    case 'FILL_IN_THE_BLANK': {
      if (!Array.isArray(answer.blanks) || answer.blanks.every((b) => !b.trim())) {
        return { ok: false, message: 'Vui lòng điền tối thiểu một ô trống.' };
      }
      return { ok: true };
    }
    case 'MATCHING_PAIRS': {
      if (!answer.pairs || Object.keys(answer.pairs).length === 0) {
        return { ok: false, message: 'Vui lòng ghép các cặp tương ứng.' };
      }
      return { ok: true };
    }
    case 'ORDERING': {
      if (!Array.isArray(answer.orderedIds) || answer.orderedIds.length === 0) {
        return { ok: false, message: 'Vui lòng sắp xếp thứ tự các mục.' };
      }
      return { ok: true };
    }
    case 'DRAG_AND_DROP': {
      if (!answer.placements || Object.keys(answer.placements).length === 0) {
        return { ok: false, message: 'Vui lòng phân loại các thẻ vào vùng tương ứng.' };
      }
      return { ok: true };
    }
    case 'NUMERICAL_CALCULATION': {
      if (!answer.rawValue?.trim()) {
        return { ok: false, message: 'Vui lòng nhập giá trị số.' };
      }
      return { ok: true };
    }
    case 'EQUATION_COMPLETION': {
      if (!answer.expression?.trim()) {
        return { ok: false, message: 'Vui lòng nhập phương trình hoặc biểu thức.' };
      }
      return { ok: true };
    }
    case 'IMAGE_BASED': {
      if (!Array.isArray(answer.selectedRegionIds) || answer.selectedRegionIds.length === 0) {
        return { ok: false, message: 'Vui lòng chọn vùng tương tác trên sơ đồ.' };
      }
      return { ok: true };
    }
    case 'GRAPH_INTERPRETATION': {
      const mode = content.graphAnswerMode ?? 'CHOICE';
      if (mode === 'CHOICE' && !answer.selectedOptionId?.trim()) {
        return { ok: false, message: 'Vui lòng chọn đáp án phân tích đồ thị.' };
      }
      if (mode === 'NUMERICAL' && !answer.rawValue?.trim()) {
        return { ok: false, message: 'Vui lòng nhập giá trị đọc được từ đồ thị.' };
      }
      if (
        mode === 'COORDINATE' &&
        (!answer.coordinate ||
          !Number.isFinite(answer.coordinate.x) ||
          !Number.isFinite(answer.coordinate.y))
      ) {
        return { ok: false, message: 'Vui lòng nhập tọa độ (x, y) hợp lệ.' };
      }
      return { ok: true };
    }
    case 'SCIENTIFIC_LABELING': {
      if (!answer.labels || Object.keys(answer.labels).length === 0) {
        return { ok: false, message: 'Vui lòng gắn nhãn cho các vị trí trên sơ đồ.' };
      }
      return { ok: true };
    }
    case 'SHORT_WRITTEN_ANSWER': {
      const text = answer.text?.trim() ?? '';
      if (!text) {
        return { ok: false, message: 'Vui lòng nhập câu trả lời ngắn.' };
      }
      const maxLen = content.maxLength ?? 1000;
      if (text.length > maxLen) {
        return { ok: false, message: `Câu trả lời tối đa ${maxLen} ký tự.` };
      }
      return { ok: true };
    }
  }
}
