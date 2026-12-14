import { DEFAULT_GRADING_RULE } from '../../shared/questionRegistry.ts';
import type {
  FeedbackMode,
  GradingRuleDTO,
  LessonActivityType,
  QuestionAnswerKey,
  QuestionContentPayload,
  QuestionDifficulty,
  QuestionExplanationDTO,
  QuestionType,
  ScienceBlock,
} from '../../shared/types.ts';
import type { EduQuestDatabase } from './database.ts';
import { QuestionRepository } from '../repositories/questionRepository.ts';

interface SeedQuestionSpec {
  key: string;
  subjectSlug: 'hoa-hoc' | 'toan-hoc' | 'vat-li' | 'sinh-hoc';
  topic: string;
  difficulty: QuestionDifficulty;
  questionType: QuestionType;
  tags: string[];
  content: QuestionContentPayload;
  answerKey: QuestionAnswerKey;
  gradingRule?: Partial<GradingRuleDTO>;
  explanation: QuestionExplanationDTO;
}

interface SeedActivityBinding {
  courseSlug: string;
  lessonSlug: string;
  title: string;
  activityType: LessonActivityType;
  feedbackMode: FeedbackMode;
  estimatedMinutes: number;
  instructions: ScienceBlock[];
  questionKeys: string[];
}

const SEED_QUESTIONS: SeedQuestionSpec[] = [
  // =========================================================================
  // CHEMISTRY 10 KNTT — UNIT 1 (CẤU TẠO NGUYÊN TỬ)
  // =========================================================================
  {
    key: 'chem10-u1-l1-mc',
    subjectSlug: 'hoa-hoc',
    topic: 'Thành phần hạt nhân nguyên tử',
    difficulty: 'BASIC',
    questionType: 'MULTIPLE_CHOICE',
    tags: ['Hóa 10 KNTT', 'Nguyên tử', 'Proton'],
    content: {
      promptBlocks: [
        {
          type: 'text',
          text: 'Hạt nhân nguyên tử được cấu tạo bởi các loại hạt cơ bản nào sau đây, và điện tích của nguyên tử trung hòa bằng bao nhiêu?',
        },
      ],
      options: [
        {
          id: 'opt-a',
          key: 'A',
          text: 'Proton mang điện dương (+) và neutron không mang điện; tổng số proton bằng tổng số electron.',
          blocks: [{ type: 'text', text: 'Proton (+) và neutron (0); số p = số e.' }],
        },
        {
          id: 'opt-b',
          key: 'B',
          text: 'Proton và electron đều nằm trong hạt nhân nguyên tử.',
          blocks: [{ type: 'text', text: 'Proton và electron nằm trong hạt nhân.' }],
        },
        {
          id: 'opt-c',
          key: 'C',
          text: 'Chỉ gồm neutron và electron chuyển động xung quanh.',
          blocks: [{ type: 'text', text: 'Chỉ gồm neutron và electron.' }],
        },
        {
          id: 'opt-d',
          key: 'D',
          text: 'Proton mang điện âm (-) và neutron mang điện dương (+).',
          blocks: [{ type: 'text', text: 'Proton (-) và neutron (+).' }],
        },
      ],
    },
    answerKey: { correctOptionId: 'opt-a' },
    explanation: {
      correctFeedback: 'Chính xác! Hạt nhân chứa proton (+1) và neutron (0), còn lớp vỏ chứa electron (-1) với số p = số e.',
      incorrectFeedback: 'Hãy nhớ vị trí các hạt: p và n nằm ở hạt nhân, e chuyển động ở lớp vỏ.',
      detailedSteps: [
        { type: 'text', text: '1. Hạt nhân nằm ở tâm nguyên tử, gồm proton (+1) và neutron (không mang điện).' },
        { type: 'text', text: '2. Lớp vỏ gồm các electron (-1). Nguyên tử trung hòa về điện nên số proton (Z) luôn bằng số electron.' },
      ],
      scientificReference: 'SGK Hóa học 10 KNTT — Bài 1: Thành phần của nguyên tử',
      relatedConcepts: ['Số hiệu nguyên tử Z', 'Điện tích hạt nhân'],
      reviewRecommendation: 'Xem lại bảng so sánh khối lượng và điện tích các hạt p, n, e.',
    },
  },
  {
    key: 'chem10-u1-l1-fib',
    subjectSlug: 'hoa-hoc',
    topic: 'Kí hiệu nguyên tử & Số khối',
    difficulty: 'BASIC',
    questionType: 'FILL_IN_THE_BLANK',
    tags: ['Hóa 10 KNTT', 'Số khối'],
    content: {
      promptBlocks: [
        { type: 'text', text: 'Cho nguyên tử Sodium có kí hiệu:' },
        { type: 'chemistry', expression: '^{23}_{11}Na', display: false },
        { type: 'text', text: '. Hãy điền lần lượt số proton ở ô 1 và số neutron ở ô 2.' },
      ],
      blanksCount: 2,
      blankPlaceholders: ['Số proton (Z)', 'Số neutron (N)'],
    },
    answerKey: {
      blankAcceptedAnswers: [
        { blankIndex: 0, accepted: ['11'] },
        { blankIndex: 1, accepted: ['12'] },
      ],
    },
    gradingRule: { partialCreditEnabled: true },
    explanation: {
      correctFeedback: 'Tuyệt vời! Z = 11 proton và N = A - Z = 23 - 11 = 12 neutron.',
      incorrectFeedback: 'Áp dụng công thức số khối A = Z + N để tính số neutron.',
      detailedSteps: [
        { type: 'math', latex: 'Z = 11 \\Rightarrow \\text{Số proton} = 11', display: true },
        { type: 'math', latex: 'N = A - Z = 23 - 11 = 12', display: true },
      ],
      scientificReference: 'SGK Hóa học 10 KNTT — Bài 2: Nguyên tố hóa học',
      relatedConcepts: ['Số khối A', 'Kí hiệu nguyên tử'],
      reviewRecommendation: 'Thực hành thêm bài toán đếm hạt cơ bản.',
    },
  },
  {
    key: 'chem10-u1-l1-match',
    subjectSlug: 'hoa-hoc',
    topic: 'Đặc tính các hạt cơ bản',
    difficulty: 'BASIC',
    questionType: 'MATCHING_PAIRS',
    tags: ['Hóa 10 KNTT', 'Hạt cơ bản'],
    content: {
      promptBlocks: [
        { type: 'text', text: 'Ghép mỗi khái niệm ở cột trái với mô tả chính xác ở cột phải.' },
      ],
      leftItems: [
        { id: 'l-p', text: 'Proton (p)' },
        { id: 'l-n', text: 'Neutron (n)' },
        { id: 'l-e', text: 'Electron (e)' },
      ],
      rightItems: [
        { id: 'r-neg', text: 'Điện tích tương đối -1, khối lượng ≈ 0,00055 amu' },
        { id: 'r-pos', text: 'Điện tích tương đối +1, nằm trong hạt nhân' },
        { id: 'r-neu', text: 'Không mang điện, khối lượng ≈ 1 amu' },
      ],
    },
    answerKey: {
      correctPairs: {
        'l-p': 'r-pos',
        'l-n': 'r-neu',
        'l-e': 'r-neg',
      },
    },
    gradingRule: { partialCreditEnabled: true },
    explanation: {
      correctFeedback: 'Chuẩn xác! Bạn đã phân biệt rõ điện tích và khối lượng của p, n, e.',
      incorrectFeedback: 'Kiểm tra lại bảng khối lượng và điện tích tương đối trong hệ amu.',
      detailedSteps: [
        { type: 'text', text: 'p (+1, ≈ 1 amu), n (0, ≈ 1 amu), e (-1, khối lượng rất nhỏ ≈ 0,00055 amu).' },
      ],
      scientificReference: 'SGK Hóa học 10 KNTT — Bài 1',
      relatedConcepts: ['Đơn vị khối lượng nguyên tử amu'],
      reviewRecommendation: 'Ôn lại tỉ lệ khối lượng proton/electron (≈ 1836 lần).',
    },
  },
  {
    key: 'chem10-u1-l1-label',
    subjectSlug: 'hoa-hoc',
    topic: 'Mô hình cấu tạo nguyên tử',
    difficulty: 'APPLICATION',
    questionType: 'SCIENTIFIC_LABELING',
    tags: ['Hóa 10 KNTT', 'Sơ đồ nguyên tử'],
    content: {
      promptBlocks: [
        { type: 'text', text: 'Gắn đúng tên thành phần cho từng vị trí (1, 2, 3) trên mô hình nguyên tử Bohr đơn giản.' },
      ],
      diagram: {
        kind: 'MOLECULAR_MODEL',
        title: 'Mô hình cấu tạo nguyên tử Carbon (Z = 6)',
        caption: 'Quan sát vùng tâm hạt nhân và các lớp vỏ electron.',
        elements: [
          { shape: 'circle', x1: 50, y1: 50, r: 34, color: '#64748b', dashed: true },
          { shape: 'circle', x1: 50, y1: 50, r: 21, color: '#0891b2', dashed: true },
          { shape: 'circle', x1: 50, y1: 50, r: 9, color: '#0f172a', fill: '#e11d48' },
          { shape: 'circle', x1: 71, y1: 50, r: 2.5, color: '#0284c7', fill: '#0284c7' },
          { shape: 'circle', x1: 29, y1: 50, r: 2.5, color: '#0284c7', fill: '#0284c7' },
          { shape: 'circle', x1: 50, y1: 16, r: 2.5, color: '#0284c7', fill: '#0284c7' },
        ],
        hotspots: [
          { id: 'hs-nucleus', label: 'Vị trí 1 (Tâm)', x: 50, y: 50, radius: 9, hint: 'Chứa p và n' },
          { id: 'hs-inner', label: 'Vị trí 2 (Lớp K)', x: 71, y: 50, radius: 6, hint: 'Lớp gần hạt nhân nhất' },
          { id: 'hs-outer', label: 'Vị trí 3 (Lớp L)', x: 50, y: 16, radius: 6, hint: 'Chứa các electron hóa trị' },
        ],
      },
      labelChoices: [
        { id: 'lbl-nucleus', text: 'Hạt nhân (Proton + Neutron)' },
        { id: 'lbl-inner', text: 'Electron lớp K (n = 1)' },
        { id: 'lbl-outer', text: 'Electron lớp ngoài cùng L (n = 2)' },
      ],
    },
    answerKey: {
      correctLabels: {
        'hs-nucleus': 'lbl-nucleus',
        'hs-inner': 'lbl-inner',
        'hs-outer': 'lbl-outer',
      },
    },
    gradingRule: { partialCreditEnabled: true },
    explanation: {
      correctFeedback: 'Chính xác! Hạt nhân ở tâm, lớp K (n = 1) ở trong và lớp L (n = 2) ở ngoài cùng.',
      incorrectFeedback: 'Chú ý thứ tự các lớp vỏ K, L, M tính từ tâm hạt nhân ra ngoài.',
      detailedSteps: [
        { type: 'text', text: 'Vị trí 1 tại tâm là hạt nhân; vị trí 2 trên quỹ đạo trong là lớp K; vị trí 3 ở quỹ đạo ngoài là lớp L.' },
      ],
      scientificReference: 'SGK Hóa học 10 KNTT — Bài 1 & Bài 3',
      relatedConcepts: ['Lớp electron', 'Mô hình Rutherford–Bohr'],
      reviewRecommendation: 'Luyện vẽ phân bố electron theo các lớp K, L, M.',
    },
  },
  {
    key: 'chem10-u1-l2-num',
    subjectSlug: 'hoa-hoc',
    topic: 'Nguyên tử khối trung bình từ đồng vị',
    difficulty: 'APPLICATION',
    questionType: 'NUMERICAL_CALCULATION',
    tags: ['Hóa 10 KNTT', 'Đồng vị', 'Tính toán'],
    content: {
      promptBlocks: [
        { type: 'text', text: 'Trong tự nhiên, nguyên tố Chlorine gồm hai đồng vị bền:' },
        { type: 'chemistry', expression: '^{35}Cl', display: false },
        { type: 'text', text: ' chiếm 75,77% và ' },
        { type: 'chemistry', expression: '^{37}Cl', display: false },
        { type: 'text', text: ' chiếm 24,23% số nguyên tử. Tính nguyên tử khối trung bình của Chlorine (đơn vị amu, làm tròn 2 chữ số thập phân).' },
      ],
      unitOptions: ['amu', 'g/mol'],
      expectedUnitHint: 'amu',
    },
    answerKey: {
      numerical: {
        targetValue: 35.48,
        acceptedUnit: 'amu',
        unitRequired: false,
        toleranceAbs: 0.05,
        toleranceRel: 0.005,
        significantFigures: null,
      },
    },
    gradingRule: { toleranceAbs: 0.05, toleranceRel: 0.005, acceptedUnit: 'amu' },
    explanation: {
      correctFeedback: 'Chính xác! Nguyên tử khối trung bình của Cl xấp xỉ 35,48 amu.',
      incorrectFeedback: 'Kiểm tra lại công thức bình quân gia quyền theo phần trăm số nguyên tử.',
      detailedSteps: [
        { type: 'math', latex: '\\overline{A}_{\\text{Cl}} = \\frac{35 \\times 75{,}77 + 37 \\times 24{,}23}{100} = 35{,}4846 \\approx 35{,}48\\text{ amu}', display: true },
      ],
      scientificReference: 'SGK Hóa học 10 KNTT — Bài 2: Nguyên tố hóa học',
      relatedConcepts: ['Đồng vị', 'Nguyên tử khối trung bình'],
      reviewRecommendation: 'Thực hành thêm bài toán tìm phần trăm đồng vị khi biết nguyên tử khối trung bình.',
    },
  },
  {
    key: 'chem10-u1-l2-ms',
    subjectSlug: 'hoa-hoc',
    topic: 'Khái niệm đồng vị & nguyên tố hóa học',
    difficulty: 'APPLICATION',
    questionType: 'MULTIPLE_SELECT',
    tags: ['Hóa 10 KNTT', 'Đồng vị'],
    content: {
      promptBlocks: [
        { type: 'text', text: 'Chọn TẤT CẢ các phát biểu đúng về đồng vị của một nguyên tố hóa học.' },
      ],
      options: [
        { id: 'ms-1', key: 'A', text: 'Các đồng vị có cùng số proton (cùng số hiệu nguyên tử Z).', blocks: [] },
        { id: 'ms-2', key: 'B', text: 'Các đồng vị khác nhau về số neutron dẫn đến khác nhau về số khối A.', blocks: [] },
        { id: 'ms-3', key: 'C', text: 'Các đồng vị có tính chất hóa học hoàn toàn khác nhau.', blocks: [] },
        { id: 'ms-4', key: 'D', text: 'Một số đồng vị phóng xạ được ứng dụng trong y học và khảo cổ học.', blocks: [] },
      ],
    },
    answerKey: {
      correctOptionIds: ['ms-1', 'ms-2', 'ms-4'],
    },
    gradingRule: { partialCreditEnabled: true },
    explanation: {
      correctFeedback: 'Chính xác! Đồng vị có cùng số p và e nên tính chất hóa học gần như giống nhau.',
      incorrectFeedback: 'Tính chất hóa học phụ thuộc chủ yếu vào cấu hình electron lớp ngoài cùng.',
      detailedSteps: [
        { type: 'text', text: 'Cùng Z nên cùng cấu hình electron -> tính chất hóa học tương tự nhau; chỉ khác số neutron (A) nên tính chất vật lí khác nhau.' },
      ],
      scientificReference: 'SGK Hóa học 10 KNTT — Bài 2',
      relatedConcepts: ['Đồng vị bền', 'Đồng vị phóng xạ'],
      reviewRecommendation: 'Ôn lại phân biệt tính chất hóa học và tính chất vật lí của đồng vị.',
    },
  },
  {
    key: 'chem10-u1-l2-dnd',
    subjectSlug: 'hoa-hoc',
    topic: 'Phân loại hạt & lớp vỏ electron',
    difficulty: 'BASIC',
    questionType: 'DRAG_AND_DROP',
    tags: ['Hóa 10 KNTT', 'Phân loại hạt'],
    content: {
      promptBlocks: [
        { type: 'text', text: 'Phân loại các đại lượng hoặc thành phần sau vào đúng hai vùng chức năng trong nguyên tử.' },
      ],
      dragItems: [
        { id: 'di-1', text: 'Proton (mang điện +1)' },
        { id: 'di-2', text: 'Neutron (không mang điện)' },
        { id: 'di-3', text: 'Orbital 2p chứa tối đa 6e' },
        { id: 'di-4', text: 'Electron lớp ngoài cùng quyết định hóa tính' },
      ],
      dropZones: [
        { id: 'dz-core', title: 'Hạt nhân nguyên tử', description: 'Quyết định số khối A và điện tích hạt nhân' },
        { id: 'dz-shell', title: 'Lớp vỏ electron', description: 'Quyết định kích thước và tính chất hóa học' },
      ],
    },
    answerKey: {
      correctPlacements: {
        'di-1': 'dz-core',
        'di-2': 'dz-core',
        'di-3': 'dz-shell',
        'di-4': 'dz-shell',
      },
    },
    gradingRule: { partialCreditEnabled: true },
    explanation: {
      correctFeedback: 'Chuẩn xác! Proton và neutron nằm ở hạt nhân; orbital và electron tạo nên lớp vỏ.',
      incorrectFeedback: 'Kiểm tra lại vai trò của hạt nhân và lớp vỏ electron.',
      detailedSteps: [
        { type: 'text', text: 'Hạt nhân gồm proton & neutron; lớp vỏ gồm các phân lớp orbital chứa electron.' },
      ],
      scientificReference: 'SGK Hóa học 10 KNTT — Chương 1',
      relatedConcepts: ['Cấu tạo nguyên tử'],
      reviewRecommendation: 'Xem lại khái niệm orbital nguyên tử (AO).',
    },
  },
  {
    key: 'chem10-u1-l3-ord',
    subjectSlug: 'hoa-hoc',
    topic: 'Thứ tự mức năng lượng phân lớp electron',
    difficulty: 'ADVANCED_APPLICATION',
    questionType: 'ORDERING',
    tags: ['Hóa 10 KNTT', 'Cấu hình electron', 'Nguyên lí vững bền'],
    content: {
      promptBlocks: [
        { type: 'text', text: 'Theo nguyên lí vững bền (quy tắc Klechkowski), hãy sắp xếp 5 phân lớp sau theo thứ tự mức năng lượng TĂNG DẦN.' },
      ],
      orderItems: [
        { id: 'ord-4s', text: '4s' },
        { id: 'ord-2p', text: '2p' },
        { id: 'ord-3d', text: '3d' },
        { id: 'ord-3p', text: '3p' },
        { id: 'ord-3s', text: '3s' },
      ],
    },
    answerKey: {
      correctOrder: ['ord-2p', 'ord-3s', 'ord-3p', 'ord-4s', 'ord-3d'],
    },
    gradingRule: { partialCreditEnabled: true },
    explanation: {
      correctFeedback: 'Chính xác! Phân lớp 4s có mức năng lượng thấp hơn 3d nên được điền trước.',
      incorrectFeedback: 'Lưu ý sự chèn mức năng lượng giữa phân lớp 4s và 3d.',
      detailedSteps: [
        { type: 'text', text: 'Thứ tự chuẩn: 1s < 2s < 2p < 3s < 3p < 4s < 3d < 4p...' },
      ],
      scientificReference: 'SGK Hóa học 10 KNTT — Bài 3: Cấu trúc lớp vỏ electron nguyên tử',
      relatedConcepts: ['Nguyên lí vững bền', 'Quy tắc Hund'],
      reviewRecommendation: 'Luyện viết cấu hình electron cho các nguyên tố chuyển tiếp Z = 21 đến Z = 30.',
    },
  },
  {
    key: 'chem10-u1-l3-short',
    subjectSlug: 'hoa-hoc',
    topic: 'Quy tắc Hund & Cấu hình electron bền',
    difficulty: 'SPECIALIZED',
    questionType: 'SHORT_WRITTEN_ANSWER',
    tags: ['Hóa 10 KNTT', 'Quy tắc Hund', 'Tự luận'],
    content: {
      promptBlocks: [
        { type: 'text', text: 'Trình bày ngắn gọn nội dung quy tắc Hund khi điền electron vào các orbital cùng phân lớp (ví dụ 2p hoặc 3d).' },
      ],
      maxLength: 500,
      placeholder: 'Nhập câu trả lời nêu rõ số electron độc thân và chiều spin...',
    },
    answerKey: {
      shortAnswer: {
        acceptedAnswers: [
          'Trong cùng một phân lớp, các electron phân bố sao cho số electron độc thân là tối đa và các electron này có chiều tự quay (spin) giống nhau.',
        ],
        requiredKeywords: ['phân lớp', 'độc thân', 'tối đa'],
        caseSensitive: false,
        manualReviewWhenNoMatch: true,
      },
    },
    gradingRule: {
      partialCreditEnabled: true,
      rubricCriteria: [
        { id: 'r1', label: 'Nêu đúng phạm vi trong cùng một phân lớp có mức năng lượng bằng nhau', points: 3 },
        { id: 'r2', label: 'Nêu được số electron độc thân là tối đa', points: 4 },
        { id: 'r3', label: 'Nêu được các electron độc thân có spin cùng chiều', points: 3 },
      ],
    },
    explanation: {
      correctFeedback: 'Xuất sắc! Bạn đã nêu chính xác bản chất quy tắc Hund.',
      incorrectFeedback: 'Nhớ nhấn mạnh hai ý: số electron độc thân tối đa và cùng chiều spin.',
      detailedSteps: [
        { type: 'text', text: 'Các electron điền vào từng orbital một trước khi ghép đôi để giảm lực đẩy tĩnh điện.' },
      ],
      scientificReference: 'SGK Hóa học 10 KNTT — Bài 3',
      relatedConcepts: ['Orbital nguyên tử', 'Nguyên lí Pauli'],
      reviewRecommendation: 'Thực hành vẽ ô lượng tử cho nguyên tử Nitrogen (Z = 7) và Oxygen (Z = 8).',
    },
  },
  {
    key: 'chem10-u4-l15-eq',
    subjectSlug: 'hoa-hoc',
    topic: 'Cân bằng phản ứng oxi hóa – khử',
    difficulty: 'ADVANCED_APPLICATION',
    questionType: 'EQUATION_COMPLETION',
    tags: ['Hóa 10 KNTT', 'Oxi hóa khử', 'Phương trình hóa học'],
    content: {
      promptBlocks: [
        { type: 'text', text: 'Lập phương trình hóa học hoàn chỉnh và cân bằng theo hệ số nguyên tối giản cho phản ứng giữa đồng và dung dịch nitric acid đặc:' },
        { type: 'chemistry', expression: 'Cu + HNO_3 \\rightarrow Cu(NO_3)_2 + NO_2 + H_2O', display: true },
      ],
      equationMode: 'CHEM',
    },
    answerKey: {
      equation: {
        mode: 'CHEM',
        acceptedExpressions: ['Cu + 4HNO3 -> Cu(NO3)2 + 2NO2 + 2H2O'],
        requireReducedStoichiometry: true,
      },
    },
    explanation: {
      correctFeedback: 'Hoàn hảo! Hệ số cân bằng 1 : 4 : 1 : 2 : 2 bảo toàn cả nguyên tử lẫn số electron trao đổi.',
      incorrectFeedback: 'Kiểm tra lại số nguyên tử H, N và O hai vế khi cân bằng thăng bằng electron.',
      detailedSteps: [
        { type: 'chemistry', expression: 'Cu^0 \\rightarrow Cu^{+2} + 2e \\quad (\\times 1)', display: true },
        { type: 'chemistry', expression: 'N^{+5} + 1e \\rightarrow N^{+4} \\quad (\\times 2)', display: true },
        { type: 'chemistry', expression: 'Cu + 4HNO_3 \\rightarrow Cu(NO_3)_2 + 2NO_2 + 2H_2O', display: true },
      ],
      scientificReference: 'SGK Hóa học 10 KNTT — Bài 15: Phản ứng oxi hóa – khử',
      relatedConcepts: ['Thăng bằng electron', 'Chất oxi hóa – Chất khử'],
      reviewRecommendation: 'Luyện thêm phản ứng với HNO3 loãng tạo khí NO.',
    },
  },
  {
    key: 'chem10-u4-l15-img',
    subjectSlug: 'hoa-hoc',
    topic: 'Nhận diện dụng cụ thí nghiệm chuẩn độ / phản ứng',
    difficulty: 'APPLICATION',
    questionType: 'IMAGE_BASED',
    tags: ['Hóa 10 KNTT', 'Thí nghiệm hóa học'],
    content: {
      promptBlocks: [
        { type: 'text', text: 'Quan sát bộ dụng cụ chuẩn độ dung dịch trên sơ đồ. Chọn vị trí chứa chất chỉ thị và dung dịch cần xác định nồng độ (bình tam giác).' },
      ],
      diagram: {
        kind: 'CHEMISTRY_APPARATUS',
        title: 'Sơ đồ hệ thống chuẩn độ dung dịch',
        caption: 'Nhấn vào đúng vùng dụng cụ theo yêu cầu.',
        elements: [
          { shape: 'line', x1: 25, y1: 88, x2: 75, y2: 88, color: '#334155' },
          { shape: 'line', x1: 30, y1: 15, x2: 30, y2: 88, color: '#475569' },
          { shape: 'rect', x1: 47, y1: 14, w: 6, h: 36, color: '#0891b2', fill: '#cffafe' },
          { shape: 'line', x1: 50, y1: 50, x2: 50, y2: 57, color: '#0891b2' },
          { shape: 'polygon', points: '44,62 56,62 63,84 37,84', color: '#0284c7', fill: '#e0f2fe' },
        ],
        hotspots: [
          { id: 'app-burette', label: 'Burette (ống nhỏ giọt có vạch chia)', x: 50, y: 32, radius: 9 },
          { id: 'app-flask', label: 'Bình tam giác (Erlenmeyer)', x: 50, y: 74, radius: 11 },
          { id: 'app-stand', label: 'Giá đỡ thí nghiệm', x: 30, y: 50, radius: 8 },
        ],
      },
    },
    answerKey: {
      correctRegionIds: ['app-flask'],
    },
    explanation: {
      correctFeedback: 'Chính xác! Bình tam giác (Erlenmeyer) đặt phía dưới dùng để chứa dung dịch cần chuẩn độ và chất chỉ thị.',
      incorrectFeedback: 'Burette phía trên chứa dung dịch chuẩn, còn bình tam giác phía dưới chứa dung dịch mẫu và chất chỉ thị.',
      detailedSteps: [
        { type: 'text', text: 'Khi chuẩn độ, nhỏ từ từ dung dịch từ burette xuống bình tam giác và lắc đều.' },
      ],
      scientificReference: 'SGK Hóa học 10 & 11 KNTT — Thực hành chuẩn độ',
      relatedConcepts: ['Burette', 'Điểm tương đương'],
      reviewRecommendation: 'Xem lại thao tác đọc vạch chất lỏng trên burette.',
    },
  },

  // =========================================================================
  // CHEMISTRY 11 KNTT — CÂN BẰNG HÓA HỌC & DUNG DỊCH
  // =========================================================================
  {
    key: 'chem11-u1-l1-graph',
    subjectSlug: 'hoa-hoc',
    topic: 'Đồ thị tốc độ & nồng độ tại trạng thái cân bằng',
    difficulty: 'APPLICATION',
    questionType: 'GRAPH_INTERPRETATION',
    tags: ['Hóa 11 KNTT', 'Cân bằng hóa học', 'Đồ thị'],
    content: {
      promptBlocks: [
        { type: 'text', text: 'Quan sát đồ thị biến thiên nồng độ của chất phản ứng A và sản phẩm B theo thời gian t (phút). Hãy xác định giá trị nồng độ cân bằng (mol/L) của sản phẩm B.' },
      ],
      graphAnswerMode: 'NUMERICAL',
      expectedUnitHint: 'mol/L',
      diagram: {
        kind: 'COORDINATE_GRAPH',
        title: 'Biến thiên nồng độ theo thời gian: A ⇌ B',
        caption: 'Trạng thái cân bằng thiết lập từ phút thứ 4 trở đi.',
        xLabel: 'Thời gian t (phút)',
        yLabel: 'Nồng độ C (mol/L)',
        xRange: [0, 6],
        yRange: [0, 1.2],
        series: [
          {
            id: 's-reactant',
            label: '[A] (Chất đầu)',
            color: '#0891b2',
            points: [
              { x: 0, y: 1.0 },
              { x: 1, y: 0.65 },
              { x: 2, y: 0.48 },
              { x: 3, y: 0.42 },
              { x: 4, y: 0.4 },
              { x: 5, y: 0.4 },
              { x: 6, y: 0.4 },
            ],
          },
          {
            id: 's-product',
            label: '[B] (Sản phẩm)',
            color: '#d97706',
            points: [
              { x: 0, y: 0.0 },
              { x: 1, y: 0.35 },
              { x: 2, y: 0.52 },
              { x: 3, y: 0.58 },
              { x: 4, y: 0.6 },
              { x: 5, y: 0.6 },
              { x: 6, y: 0.6 },
            ],
          },
        ],
      },
    },
    answerKey: {
      graphNumerical: {
        targetValue: 0.6,
        toleranceAbs: 0.03,
        acceptedUnit: 'mol/L',
      },
    },
    gradingRule: { toleranceAbs: 0.03 },
    explanation: {
      correctFeedback: 'Chính xác! Từ t = 4 phút, đường [B] đi ngang ổn định ở mức 0,6 mol/L.',
      incorrectFeedback: 'Đọc tung độ của đường màu cam [B] tại vùng đường cong đi ngang song song trục hoành.',
      detailedSteps: [
        { type: 'text', text: 'Khi đạt cân bằng, nồng độ các chất không đổi theo thời gian: [A] = 0,4 mol/L và [B] = 0,6 mol/L.' },
      ],
      scientificReference: 'SGK Hóa học 11 KNTT — Bài 1: Khái niệm về cân bằng hóa học',
      relatedConcepts: ['Trạng thái cân bằng động', 'Hằng số cân bằng Kc'],
      reviewRecommendation: 'Tính thử hằng số cân bằng Kc = [B]/[A] = 0,6 / 0,4 = 1,5.',
    },
  },
  {
    key: 'chem11-u1-l2-eq',
    subjectSlug: 'hoa-hoc',
    topic: 'Phương trình ion rút gọn acid – base',
    difficulty: 'APPLICATION',
    questionType: 'EQUATION_COMPLETION',
    tags: ['Hóa 11 KNTT', 'Điện li', 'Ion'],
    content: {
      promptBlocks: [
        { type: 'text', text: 'Viết phương trình ion rút gọn cho phản ứng trung hòa giữa dung dịch acid mạnh và base mạnh (dùng H^+ và OH^-).' },
      ],
      equationMode: 'CHEM',
    },
    answerKey: {
      equation: {
        mode: 'CHEM',
        acceptedExpressions: ['H^+ + OH^- -> H2O'],
        requireReducedStoichiometry: true,
      },
    },
    explanation: {
      correctFeedback: 'Chuẩn xác! Cả nguyên tử lẫn điện tích hai vế đều bảo toàn (+1 - 1 = 0).',
      incorrectFeedback: 'Kiểm tra kí hiệu điện tích H^+ và OH^- cùng phân tử H2O.',
      detailedSteps: [
        { type: 'chemistry', expression: 'H^+ + OH^- \\rightarrow H_2O', display: true },
      ],
      scientificReference: 'SGK Hóa học 11 KNTT — Bài 2: Cân bằng trong dung dịch nước',
      relatedConcepts: ['Thuyết Bronsted–Lowry', 'Phản ứng trung hòa'],
      reviewRecommendation: 'Ôn lại các chất điện li mạnh và chất điện li yếu.',
    },
  },

  // =========================================================================
  // CHEMISTRY 12 KNTT — ESTER & PIN ĐIỆN
  // =========================================================================
  {
    key: 'chem12-u1-l1-eq',
    subjectSlug: 'hoa-hoc',
    topic: 'Phản ứng xà phòng hóa ethyl acetate',
    difficulty: 'APPLICATION',
    questionType: 'EQUATION_COMPLETION',
    tags: ['Hóa 12 KNTT', 'Ester', 'Xà phòng hóa'],
    content: {
      promptBlocks: [
        { type: 'text', text: 'Hoàn thành phương trình hóa học thủy phân ethyl acetate trong dung dịch NaOH đun nóng:' },
        { type: 'chemistry', expression: 'CH_3COOC_2H_5 + NaOH \\rightarrow ?', display: true },
      ],
      equationMode: 'CHEM',
    },
    answerKey: {
      equation: {
        mode: 'CHEM',
        acceptedExpressions: ['CH3COOC2H5 + NaOH -> CH3COONa + C2H5OH'],
        requireReducedStoichiometry: true,
      },
    },
    explanation: {
      correctFeedback: 'Chính xác! Sản phẩm thu được là muối sodium acetate và ethanol.',
      incorrectFeedback: 'Phản ứng xà phòng hóa tạo muối của carboxylic acid và alcohol tương ứng.',
      detailedSteps: [
        { type: 'chemistry', expression: 'CH_3COOC_2H_5 + NaOH \\xrightarrow{t^\\circ} CH_3COONa + C_2H_5OH', display: true },
      ],
      scientificReference: 'SGK Hóa học 12 KNTT — Bài 1: Ester – Lipid',
      relatedConcepts: ['Phản ứng một chiều', 'Thủy phân ester'],
      reviewRecommendation: 'So sánh phản ứng thủy phân ester trong môi trường acid và kiềm.',
    },
  },
  {
    key: 'chem12-u5-l15-num',
    subjectSlug: 'hoa-hoc',
    topic: 'Sức điện động chuẩn của pin Galvani',
    difficulty: 'OLYMPIAD',
    questionType: 'NUMERICAL_CALCULATION',
    tags: ['Hóa 12 KNTT', 'Pin điện', 'Thế điện cực'],
    content: {
      promptBlocks: [
        { type: 'text', text: 'Cho thế điện cực chuẩn:' },
        { type: 'math', latex: 'E^\\circ_{\\text{Zn}^{2+}/\\text{Zn}} = -0{,}76\\text{ V},\\quad E^\\circ_{\\text{Cu}^{2+}/\\text{Cu}} = +0{,}34\\text{ V}', display: true },
        { type: 'text', text: 'Tính sức điện động chuẩn (V) của pin điện hóa Zn – Cu ở điều kiện chuẩn.' },
      ],
      unitOptions: ['V', 'mV'],
      expectedUnitHint: 'V',
    },
    answerKey: {
      numerical: {
        targetValue: 1.1,
        acceptedUnit: 'V',
        unitRequired: true,
        toleranceAbs: 0.01,
        toleranceRel: 0.01,
        significantFigures: null,
      },
    },
    gradingRule: { unitRequired: true, acceptedUnit: 'V', toleranceAbs: 0.01 },
    explanation: {
      correctFeedback: 'Chính xác! Pin Zn–Cu có sức điện động chuẩn E° = 1,10 V (hoặc 1100 mV).',
      incorrectFeedback: 'Áp dụng công thức E°(pin) = E°(cathode) - E°(anode) với Cu là cực dương, Zn là cực âm.',
      detailedSteps: [
        { type: 'math', latex: 'E^\\circ_{\\text{pin}} = E^\\circ_{\\text{Cu}^{2+}/\\text{Cu}} - E^\\circ_{\\text{Zn}^{2+}/\\text{Zn}} = 0{,}34 - (-0{,}76) = 1{,}10\\text{ V}', display: true },
      ],
      scientificReference: 'SGK Hóa học 12 KNTT — Bài 15: Thế điện cực và nguồn điện hóa học',
      relatedConcepts: ['Cực âm Anode', 'Cực dương Cathode'],
      reviewRecommendation: 'Thực hành xác định chiều dòng electron chạy từ anode sang cathode.',
    },
  },

  // =========================================================================
  // MATHEMATICS — HÀM SỐ, ĐẠO HÀM, LƯỢNG GIÁC
  // =========================================================================
  {
    key: 'math-fn-graph',
    subjectSlug: 'toan-hoc',
    topic: 'Đọc tọa độ đỉnh Parabol trên đồ thị',
    difficulty: 'APPLICATION',
    questionType: 'GRAPH_INTERPRETATION',
    tags: ['Toán 10', 'Parabol', 'Đồ thị'],
    content: {
      promptBlocks: [
        { type: 'text', text: 'Cho đồ thị hàm số bậc hai:' },
        { type: 'math', latex: 'y = x^2 - 4x + 3', display: false },
        { type: 'text', text: '. Hãy xác định tọa độ (x, y) của đỉnh Parabol I.' },
      ],
      graphAnswerMode: 'COORDINATE',
      diagram: {
        kind: 'COORDINATE_GRAPH',
        title: 'Đồ thị hàm số y = x² - 4x + 3',
        xLabel: 'x',
        yLabel: 'y',
        xRange: [-1, 5],
        yRange: [-2, 6],
        series: [
          {
            id: 'parabola',
            label: 'y = x² - 4x + 3',
            color: '#4f46e5',
            points: [
              { x: -0.5, y: 5.25 },
              { x: 0, y: 3 },
              { x: 1, y: 0 },
              { x: 2, y: -1 },
              { x: 3, y: 0 },
              { x: 4, y: 3 },
              { x: 4.5, y: 5.25 },
            ],
          },
        ],
      },
    },
    answerKey: {
      graphCoordinate: { x: 2, y: -1, tolerance: 0.1 },
    },
    explanation: {
      correctFeedback: 'Tuyệt vời! Đỉnh Parabol nằm tại I(2; -1).',
      incorrectFeedback: 'Dùng công thức hoành độ đỉnh x_I = -b/(2a) và thay vào tìm y_I.',
      detailedSteps: [
        { type: 'math', latex: 'x_I = -\\frac{-4}{2\\cdot 1} = 2,\\quad y_I = 2^2 - 4\\cdot 2 + 3 = -1', display: true },
      ],
      scientificReference: 'Toán 10 — Chương Hàm số bậc hai',
      relatedConcepts: ['Trục đối xứng', 'Giá trị nhỏ nhất'],
      reviewRecommendation: 'Kiểm tra lại khoảng đồng biến (2; +∞) và nghịch biến (-∞; 2).',
    },
  },
  {
    key: 'math-calc-eq',
    subjectSlug: 'toan-hoc',
    topic: 'Đạo hàm hàm đa thức',
    difficulty: 'APPLICATION',
    questionType: 'EQUATION_COMPLETION',
    tags: ['Giải tích 12', 'Đạo hàm'],
    content: {
      promptBlocks: [
        { type: 'text', text: 'Tìm biểu thức đạo hàm bậc nhất' },
        { type: 'math', latex: "f'(x)", display: false },
        { type: 'text', text: 'của hàm số' },
        { type: 'math', latex: 'f(x) = x^3 - 3x^2 + 2', display: true },
        { type: 'text', text: 'Nhập biểu thức theo biến x (ví dụ dạng đa thức hoặc nhân tử tương đương):' },
      ],
      equationMode: 'MATH',
      equationPrefix: "f'(x) =",
    },
    answerKey: {
      equation: {
        mode: 'MATH',
        acceptedExpressions: ['3*x^2 - 6*x', '3*x*(x - 2)'],
        variables: ['x'],
      },
    },
    explanation: {
      correctFeedback: "Chính xác! f'(x) = 3x² - 6x = 3x(x - 2) — hệ thống chấp nhận mọi biểu thức đại số tương đương.",
      incorrectFeedback: 'Áp dụng quy tắc đạo hàm lũy thừa (x^n)\' = n·x^{n-1}.',
      detailedSteps: [
        { type: 'math', latex: "f'(x) = 3x^2 - 6x = 3x(x - 2)", display: true },
      ],
      scientificReference: 'Giải tích 12 — Ứng dụng đạo hàm',
      relatedConcepts: ['Cực trị hàm số', 'Đạo hàm sơ cấp'],
      reviewRecommendation: 'Tìm thêm nghiệm của f\'(x) = 0 để xác định điểm cực đại, cực tiểu.',
    },
  },
  {
    key: 'math-trig-mc',
    subjectSlug: 'toan-hoc',
    topic: 'Giá trị lượng giác đặc biệt',
    difficulty: 'BASIC',
    questionType: 'MULTIPLE_CHOICE',
    tags: ['Lượng giác', 'Toán 11'],
    content: {
      promptBlocks: [
        { type: 'text', text: 'Giá trị của' },
        { type: 'math', latex: '\\sin\\left(\\frac{\\pi}{6}\\right) + \\cos\\left(\\frac{\\pi}{3}\\right)', display: false },
        { type: 'text', text: 'bằng bao nhiêu?' },
      ],
      options: [
        { id: 'm-1', key: 'A', text: '1', blocks: [{ type: 'math', latex: '1' }] },
        { id: 'm-2', key: 'B', text: '√3', blocks: [{ type: 'math', latex: '\\sqrt{3}' }] },
        { id: 'm-3', key: 'C', text: '1/2', blocks: [{ type: 'math', latex: '\\frac{1}{2}' }] },
        { id: 'm-4', key: 'D', text: '0', blocks: [{ type: 'math', latex: '0' }] },
      ],
    },
    answerKey: { correctOptionId: 'm-1' },
    explanation: {
      correctFeedback: 'Chính xác! sin(π/6) = 1/2 và cos(π/3) = 1/2 nên tổng bằng 1.',
      incorrectFeedback: 'Nhớ tính chất hai góc phụ nhau (π/6 + π/3 = π/2).',
      detailedSteps: [
        { type: 'math', latex: '\\sin\\frac{\\pi}{6} + \\cos\\frac{\\pi}{3} = \\frac{1}{2} + \\frac{1}{2} = 1', display: true },
      ],
      scientificReference: 'Toán 11 — Lượng giác',
      relatedConcepts: ['Đường tròn lượng giác'],
      reviewRecommendation: 'Ôn lại bảng giá trị lượng giác các cung đặc biệt.',
    },
  },

  // =========================================================================
  // PHYSICS — ĐỊNH LUẬT NEWTON, VECTOR & DAO ĐỘNG
  // =========================================================================
  {
    key: 'phys-newton-num',
    subjectSlug: 'vat-li',
    topic: 'Định luật II Newton & quy đổi đơn vị',
    difficulty: 'APPLICATION',
    questionType: 'NUMERICAL_CALCULATION',
    tags: ['Vật lí 10', 'Định luật Newton', 'Đơn vị'],
    content: {
      promptBlocks: [
        { type: 'text', text: 'Một xe thử nghiệm có khối lượng' },
        { type: 'quantity', symbol: 'm', value: '500', unit: 'kg' },
        { type: 'text', text: 'tăng tốc với gia tốc' },
        { type: 'quantity', symbol: 'a', value: '2,4', unit: 'm/s^2' },
        { type: 'text', text: 'trên đường thẳng ngang không ma sát. Tính độ lớn hợp lực tác dụng lên xe (nhập kèm đơn vị N hoặc kN, giữ 3 chữ số có nghĩa).' },
      ],
      unitOptions: ['N', 'kN'],
      expectedUnitHint: 'N hoặc kN',
    },
    answerKey: {
      numerical: {
        targetValue: 1200,
        acceptedUnit: 'N',
        unitRequired: true,
        toleranceAbs: 5,
        toleranceRel: 0.01,
        significantFigures: null,
      },
    },
    gradingRule: { unitRequired: true, acceptedUnit: 'N', toleranceAbs: 5 },
    explanation: {
      correctFeedback: 'Chính xác! F = m·a = 500 × 2,4 = 1200 N = 1,2 kN.',
      incorrectFeedback: 'Kiểm tra phép nhân F = m·a và đơn vị lực (N hoặc kN).',
      detailedSteps: [
        { type: 'math', latex: 'F = m \\cdot a = 500 \\times 2{,}4 = 1200\\text{ N} = 1{,}2\\text{ kN}', display: true },
      ],
      scientificReference: 'Vật lí 10 — Ba định luật Newton',
      relatedConcepts: ['Định luật II Newton', 'Quy đổi đơn vị SI'],
      reviewRecommendation: 'Thực hành phân tích lực trong hệ quy chiếu gắn với mặt đất.',
    },
  },
  {
    key: 'phys-vector-img',
    subjectSlug: 'vat-li',
    topic: 'Phân tích lực trên sơ đồ vector',
    difficulty: 'APPLICATION',
    questionType: 'IMAGE_BASED',
    tags: ['Vật lí 10', 'Vector lực'],
    content: {
      promptBlocks: [
        { type: 'text', text: 'Quan sát sơ đồ các lực tác dụng lên vật đặt trên mặt sàn nằm ngang khi vật đang trượt sang phải. Hãy chọn mũi tên biểu diễn PHẢN LỰC PHÁP TUYẾN N của mặt sàn.' },
      ],
      diagram: {
        kind: 'PHYSICS_VECTOR',
        title: 'Sơ đồ phân tích lực (Free-Body Diagram)',
        caption: 'Vật chuyển động trượt sang phải.',
        elements: [
          { shape: 'line', x1: 10, y1: 72, x2: 90, y2: 72, color: '#475569' },
          { shape: 'rect', x1: 38, y1: 46, w: 24, h: 26, color: '#d97706', fill: '#fef3c7' },
          { shape: 'arrow', x1: 50, y1: 46, x2: 50, y2: 20, color: '#0284c7', label: 'N' },
          { shape: 'arrow', x1: 50, y1: 72, x2: 50, y2: 92, color: '#dc2626', label: 'P' },
          { shape: 'arrow', x1: 62, y1: 59, x2: 86, y2: 59, color: '#059669', label: 'Fk' },
          { shape: 'arrow', x1: 38, y1: 65, x2: 18, y2: 65, color: '#64748b', label: 'Fms' },
        ],
        hotspots: [
          { id: 'vec-n', label: 'Vector hướng thẳng đứng lên trên (N)', x: 50, y: 26, radius: 9 },
          { id: 'vec-p', label: 'Vector trọng lực hướng xuống (P)', x: 50, y: 84, radius: 8 },
          { id: 'vec-fk', label: 'Vector lực kéo sang phải (Fk)', x: 78, y: 59, radius: 8 },
          { id: 'vec-fms', label: 'Vector lực ma sát ngược chiều (Fms)', x: 24, y: 65, radius: 8 },
        ],
      },
    },
    answerKey: {
      correctRegionIds: ['vec-n'],
    },
    explanation: {
      correctFeedback: 'Chính xác! Phản lực pháp tuyến N luôn vuông góc với bề mặt tiếp xúc và hướng lên.',
      incorrectFeedback: 'Phản lực N hướng vuông góc ra ngoài mặt tiếp xúc, cân bằng với trọng lực P trên phương thẳng đứng.',
      detailedSteps: [
        { type: 'text', text: 'Vector hướng lên trên (màu xanh dương) là phản lực pháp tuyến N; vector hướng xuống là trọng lực P.' },
      ],
      scientificReference: 'Vật lí 10 — Tổng hợp và phân tích lực',
      relatedConcepts: ['Phản lực pháp tuyến', 'Lực ma sát trượt'],
      reviewRecommendation: 'Thực hành thêm phân tích lực trên mặt phẳng nghiêng.',
    },
  },
  {
    key: 'phys-shm-graph',
    subjectSlug: 'vat-li',
    topic: 'Đọc biên độ dao động điều hòa từ đồ thị',
    difficulty: 'ADVANCED_APPLICATION',
    questionType: 'GRAPH_INTERPRETATION',
    tags: ['Vật lí 11', 'Dao động điều hòa', 'Đồ thị'],
    content: {
      promptBlocks: [
        { type: 'text', text: 'Từ đồ thị li độ x(t) của một chất điểm dao động điều hòa dưới đây, hãy xác định BIÊN ĐỘ DAO ĐỘNG A (đơn vị cm).' },
      ],
      graphAnswerMode: 'NUMERICAL',
      expectedUnitHint: 'cm',
      diagram: {
        kind: 'COORDINATE_GRAPH',
        title: 'Đồ thị li độ dao động điều hòa x(t)',
        xLabel: 'Thời gian t (s)',
        yLabel: 'Li độ x (cm)',
        xRange: [0, 2],
        yRange: [-8, 8],
        series: [
          {
            id: 'shm-wave',
            label: 'x(t) = 6 cos(πt)',
            color: '#d97706',
            points: [
              { x: 0, y: 6 },
              { x: 0.25, y: 4.24 },
              { x: 0.5, y: 0 },
              { x: 0.75, y: -4.24 },
              { x: 1.0, y: -6 },
              { x: 1.25, y: -4.24 },
              { x: 1.5, y: 0 },
              { x: 1.75, y: 4.24 },
              { x: 2.0, y: 6 },
            ],
          },
        ],
      },
    },
    answerKey: {
      graphNumerical: { targetValue: 6, toleranceAbs: 0.2, acceptedUnit: 'cm' },
    },
    explanation: {
      correctFeedback: 'Chính xác! Li độ cực đại trên đồ thị là +6 cm nên biên độ A = 6 cm.',
      incorrectFeedback: 'Biên độ dao động A là giá trị cực đại của li độ |x|_max.',
      detailedSteps: [
        { type: 'math', latex: 'A = x_{\\max} = 6\\text{ cm},\\quad T = 2\\text{ s}', display: true },
      ],
      scientificReference: 'Vật lí 11 — Dao động điều hòa',
      relatedConcepts: ['Biên độ', 'Chu kì dao động'],
      reviewRecommendation: 'Thử tính thêm tần số góc ω = 2π/T = π rad/s.',
    },
  },

  // =========================================================================
  // BIOLOGY — TẾ BÀO NHÂN THỰC & DI TRUYỀN PHÂN TỬ
  // =========================================================================
  {
    key: 'bio-cell-label',
    subjectSlug: 'sinh-hoc',
    topic: 'Nhận diện bào quan tế bào nhân thực',
    difficulty: 'BASIC',
    questionType: 'SCIENTIFIC_LABELING',
    tags: ['Sinh học 10', 'Tế bào nhân thực'],
    content: {
      promptBlocks: [
        { type: 'text', text: 'Gắn đúng tên bào quan cho 3 vị trí được đánh dấu trên sơ đồ tế bào nhân thực.' },
      ],
      diagram: {
        kind: 'BIOLOGY_CELL',
        title: 'Cấu trúc cơ bản của tế bào nhân thực',
        caption: 'Chú ý lớp màng bao bọc ngoài, nhân tế bào và nhà máy năng lượng ATP.',
        elements: [
          { shape: 'circle', x1: 50, y1: 50, r: 38, color: '#059669', fill: '#ecfdf5' },
          { shape: 'circle', x1: 42, y1: 44, r: 14, color: '#4f46e5', fill: '#e0e7ff' },
          { shape: 'rect', x1: 63, y1: 54, w: 15, h: 9, color: '#d97706', fill: '#fef3c7' },
        ],
        hotspots: [
          { id: 'bio-mem', label: 'Vị trí 1 (Lớp bao ngoài)', x: 50, y: 12, radius: 7 },
          { id: 'bio-nuc', label: 'Vị trí 2 (Cấu trúc tròn lớn ở trung tâm)', x: 42, y: 44, radius: 10 },
          { id: 'bio-mito', label: 'Vị trí 3 (Bào quan hình bầu dục tạo ATP)', x: 70, y: 58, radius: 8 },
        ],
      },
      labelChoices: [
        { id: 'lbl-mem', text: 'Màng sinh chất (Plasma membrane)' },
        { id: 'lbl-nuc', text: 'Nhân tế bào (Chứa vật chất di truyền DNA)' },
        { id: 'lbl-mito', text: 'Ti thể (Tổng hợp ATP)' },
      ],
    },
    answerKey: {
      correctLabels: {
        'bio-mem': 'lbl-mem',
        'bio-nuc': 'lbl-nuc',
        'bio-mito': 'lbl-mito',
      },
    },
    gradingRule: { partialCreditEnabled: true },
    explanation: {
      correctFeedback: 'Tuyệt vời! Bạn đã nhận diện đúng màng sinh chất, nhân tế bào và ti thể.',
      incorrectFeedback: 'Kiểm tra lại chức năng của nhân (lưu giữ DNA) và ti thể (hô hấp tế bào tạo ATP).',
      detailedSteps: [
        { type: 'text', text: 'Màng sinh chất kiểm soát trao đổi chất; Nhân điều khiển hoạt động sống; Ti thể tạo năng lượng ATP.' },
      ],
      scientificReference: 'Sinh học 10 — Cấu trúc tế bào nhân thực',
      relatedConcepts: ['Bào quan', 'ATP'],
      reviewRecommendation: 'So sánh thêm bào quan lục lạp ở tế bào thực vật.',
    },
  },
  {
    key: 'bio-dna-ord',
    subjectSlug: 'sinh-hoc',
    topic: 'Trình tự nhân đôi DNA và phiên mã',
    difficulty: 'APPLICATION',
    questionType: 'ORDERING',
    tags: ['Sinh học 12', 'Nhân đôi DNA'],
    content: {
      promptBlocks: [
        { type: 'text', text: 'Sắp xếp các bước sau theo đúng trình tự diễn ra quá trình tổng hợp protein (Học thuyết trung tâm sinh học phân tử).' },
      ],
      orderItems: [
        { id: 'b-trans', text: 'Phiên mã tổng hợp phân tử mRNA từ mạch khuôn DNA.' },
        { id: 'b-rep', text: 'Nhân đôi DNA theo nguyên tắc bán bảo toàn tại nhân tế bào.' },
        { id: 'b-fold', text: 'Chuỗi polypeptide cuộn xoắn tạo cấu trúc không gian của protein hoạt động.' },
        { id: 'b-transl', text: 'Dịch mã tại ribosome với sự tham gia của tRNA mang amino acid.' },
      ],
    },
    answerKey: {
      correctOrder: ['b-rep', 'b-trans', 'b-transl', 'b-fold'],
    },
    gradingRule: { partialCreditEnabled: true },
    explanation: {
      correctFeedback: 'Chính xác! DNA → (Phiên mã) → mRNA → (Dịch mã) → Polypeptide → Protein.',
      incorrectFeedback: 'Nhớ chiều truyền thông tin di truyền: DNA -> RNA -> Protein.',
      detailedSteps: [
        { type: 'text', text: '1. Nhân đôi DNA -> 2. Phiên mã tạo mRNA -> 3. Dịch mã tạo chuỗi polypeptide -> 4. Biến đổi thành protein.' },
      ],
      scientificReference: 'Sinh học 12 — Cơ chế di truyền phân tử',
      relatedConcepts: ['Học thuyết trung tâm', 'Phiên mã & Dịch mã'],
      reviewRecommendation: 'Ôn lại nguyên tắc bổ sung A-U, T-A, G-C trong phiên mã.',
    },
  },
  {
    key: 'bio-mrna-fib',
    subjectSlug: 'sinh-hoc',
    topic: 'Nguyên tắc bổ sung trong phiên mã',
    difficulty: 'APPLICATION',
    questionType: 'FILL_IN_THE_BLANK',
    tags: ['Sinh học 12', 'Phiên mã', 'mRNA'],
    content: {
      promptBlocks: [
        { type: 'text', text: 'Một đoạn mạch khuôn của gene có trình tự nucleotide là' },
        { type: 'text', text: "3'-TAC GGT-5'." },
        { type: 'text', text: 'Hãy viết trình tự mRNA tương ứng theo chiều 5\' → 3\' (viết liền 6 kí tự in hoa, ví dụ AUGCCC):' },
      ],
      blanksCount: 1,
      blankPlaceholders: ['Trình tự 6 nucleotide trên mRNA (5\' → 3\')'],
    },
    answerKey: {
      blankAcceptedAnswers: [{ blankIndex: 0, accepted: ['AUGCCA'], caseSensitive: false }],
    },
    explanation: {
      correctFeedback: 'Chính xác! Mạch khuôn 3\'-TAC GGT-5\' phiên mã thành 5\'-AUG CCA-3\'.',
      incorrectFeedback: 'Lưu ý: Trên mRNA không có T mà thay bằng U (A khuôn bắt cặp với U).',
      detailedSteps: [
        { type: 'text', text: 'T→A, A→U, C→G, G→C nên 3\'-TAC GGT-5\' → 5\'-AUG CCA-3\'.' },
      ],
      scientificReference: 'Sinh học 12 — Phiên mã',
      relatedConcepts: ['Bộ ba mở đầu AUG', 'Nguyên tắc bổ sung'],
      reviewRecommendation: 'Luyện giải thêm bài tập đếm số nucleotide từng loại trên mRNA.',
    },
  },
];

const SEED_ACTIVITIES: SeedActivityBinding[] = [
  // Hóa học 10 KNTT (Deepest coverage across multiple chapters!)
  {
    courseSlug: 'hoa-hoc-10-kntt',
    lessonSlug: 'bai-1-thanh-phan-cua-nguyen-tu',
    title: 'Thực hành tương tác: Cấu tạo hạt nhân & mô hình nguyên tử',
    activityType: 'PRACTICE',
    feedbackMode: 'IMMEDIATE',
    estimatedMinutes: 10,
    instructions: [
      { type: 'text', text: 'Trả lời từng câu hỏi về proton, neutron, electron và nhận phản hồi giải thích tức thì.' },
    ],
    questionKeys: ['chem10-u1-l1-mc', 'chem10-u1-l1-fib', 'chem10-u1-l1-match', 'chem10-u1-l1-label'],
  },
  {
    courseSlug: 'hoa-hoc-10-kntt',
    lessonSlug: 'bai-2-nguyen-to-hoa-hoc',
    title: 'Thực hành tương tác: Đồng vị & Nguyên tử khối trung bình',
    activityType: 'PRACTICE',
    feedbackMode: 'IMMEDIATE',
    estimatedMinutes: 12,
    instructions: [
      { type: 'text', text: 'Vận dụng công thức tính nguyên tử khối trung bình và phân loại đặc điểm hạt.' },
    ],
    questionKeys: ['chem10-u1-l2-num', 'chem10-u1-l2-ms', 'chem10-u1-l2-dnd'],
  },
  {
    courseSlug: 'hoa-hoc-10-kntt',
    lessonSlug: 'bai-3-cau-truc-lop-vo-electron',
    title: 'Thực hành tương tác: Phân lớp Orbital & Quy tắc Hund',
    activityType: 'PRACTICE',
    feedbackMode: 'IMMEDIATE',
    estimatedMinutes: 12,
    instructions: [
      { type: 'text', text: 'Hoàn thành sắp xếp mức năng lượng và trình bày quy tắc Hund.' },
    ],
    questionKeys: ['chem10-u1-l3-ord', 'chem10-u1-l3-short'],
  },
  {
    courseSlug: 'hoa-hoc-10-kntt',
    lessonSlug: 'bai-4-on-tap-chuong-1',
    title: 'Kiểm tra tổng kết Chương 1: Cấu tạo nguyên tử',
    activityType: 'CHECKPOINT',
    feedbackMode: 'POST_SUBMIT',
    estimatedMinutes: 15,
    instructions: [
      { type: 'text', text: 'Bài đánh giá cuối chương (chế độ nộp toàn bài mới hiển thị đáp án và lời giải chi tiết). Đạt >= 60% để hoàn thành, >= 90% để thành thạo.' },
    ],
    questionKeys: ['chem10-u1-l1-mc', 'chem10-u1-l2-num', 'chem10-u1-l3-ord', 'chem10-u1-l2-ms'],
  },
  {
    courseSlug: 'hoa-hoc-10-kntt',
    lessonSlug: 'bai-15-phan-ung-oxi-hoa-khu',
    title: 'Thực hành tương tác: Cân bằng Oxi hóa – Khử & Chuẩn độ',
    activityType: 'PRACTICE',
    feedbackMode: 'IMMEDIATE',
    estimatedMinutes: 12,
    instructions: [
      { type: 'text', text: 'Hệ thống kiểm tra bảo toàn nguyên tố và hệ số cân bằng tối giản.' },
    ],
    questionKeys: ['chem10-u4-l15-eq', 'chem10-u4-l15-img'],
  },
  // Hóa học 11 & 12 KNTT
  {
    courseSlug: 'hoa-hoc-11-kntt',
    lessonSlug: 'bai-1-khai-niem-can-bang-hoa-hoc',
    title: 'Phân tích đồ thị Cân bằng hóa học',
    activityType: 'PRACTICE',
    feedbackMode: 'IMMEDIATE',
    estimatedMinutes: 10,
    instructions: [
      { type: 'text', text: 'Đọc giá trị nồng độ tại trạng thái cân bằng từ đồ thị thực nghiệm.' },
    ],
    questionKeys: ['chem11-u1-l1-graph'],
  },
  {
    courseSlug: 'hoa-hoc-11-kntt',
    lessonSlug: 'bai-2-can-bang-trong-dung-dich-nuoc',
    title: 'Phương trình ion rút gọn & Chuẩn độ dung dịch',
    activityType: 'PRACTICE',
    feedbackMode: 'IMMEDIATE',
    estimatedMinutes: 10,
    instructions: [
      { type: 'text', text: 'Viết phương trình ion có kiểm tra bảo toàn điện tích và chọn dụng cụ chuẩn độ.' },
    ],
    questionKeys: ['chem11-u1-l2-eq', 'chem10-u4-l15-img'],
  },
  {
    courseSlug: 'hoa-hoc-12-kntt',
    lessonSlug: 'bai-1-ester-lipid',
    title: 'Phản ứng Xà phòng hóa Ester',
    activityType: 'PRACTICE',
    feedbackMode: 'IMMEDIATE',
    estimatedMinutes: 10,
    instructions: [
      { type: 'text', text: 'Hoàn thiện phương trình thủy phân ester trong môi trường kiềm.' },
    ],
    questionKeys: ['chem12-u1-l1-eq'],
  },
  {
    courseSlug: 'hoa-hoc-12-kntt',
    lessonSlug: 'bai-15-the-dien-cuc-nguon-dien',
    title: 'Tính toán Sức điện động Pin Galvani',
    activityType: 'PRACTICE',
    feedbackMode: 'IMMEDIATE',
    estimatedMinutes: 12,
    instructions: [
      { type: 'text', text: 'Tính sức điện động chuẩn kèm đơn vị V hoặc mV.' },
    ],
    questionKeys: ['chem12-u5-l15-num'],
  },
  // Toán học
  {
    courseSlug: 'toan-thpt-nen-tang',
    lessonSlug: 'ham-so-bac-hai-parabol',
    title: 'Thực hành đồ thị Parabol & Giá trị lượng giác',
    activityType: 'PRACTICE',
    feedbackMode: 'IMMEDIATE',
    estimatedMinutes: 12,
    instructions: [
      { type: 'text', text: 'Xác định tọa độ đỉnh Parabol trực tiếp từ đồ thị hàm số.' },
    ],
    questionKeys: ['math-fn-graph', 'math-trig-mc'],
  },
  {
    courseSlug: 'toan-thpt-nen-tang',
    lessonSlug: 'on-tap-ham-so-luong-giac',
    title: 'Kiểm tra tổng kết Hàm số & Lượng giác',
    activityType: 'CHECKPOINT',
    feedbackMode: 'POST_SUBMIT',
    estimatedMinutes: 12,
    instructions: [
      { type: 'text', text: 'Nộp toàn bài để xem kết quả và lời giải chi tiết.' },
    ],
    questionKeys: ['math-trig-mc', 'math-fn-graph'],
  },
  {
    courseSlug: 'giai-tich-nang-cao',
    lessonSlug: 'cuc-tri-va-gia-tri-lon-nhat',
    title: 'Kiểm tra biểu thức Đạo hàm tương đương',
    activityType: 'PRACTICE',
    feedbackMode: 'IMMEDIATE',
    estimatedMinutes: 10,
    instructions: [
      { type: 'text', text: 'Nhập biểu thức đại số đạo hàm theo biến x.' },
    ],
    questionKeys: ['math-calc-eq'],
  },
  // Vật lí
  {
    courseSlug: 'vat-li-thpt-co-ban',
    lessonSlug: 'ba-dinh-luat-newton',
    title: 'Thực hành Động lực học & Phân tích Vector lực',
    activityType: 'PRACTICE',
    feedbackMode: 'IMMEDIATE',
    estimatedMinutes: 12,
    instructions: [
      { type: 'text', text: 'Tính độ lớn hợp lực kèm đơn vị SI và xác định phản lực trên sơ đồ.' },
    ],
    questionKeys: ['phys-newton-num', 'phys-vector-img'],
  },
  {
    courseSlug: 'dao-dong-song-dien-tu',
    lessonSlug: 'phuong-trinh-dao-dong-dieu-hoa',
    title: 'Đọc đồ thị Dao động điều hòa',
    activityType: 'PRACTICE',
    feedbackMode: 'IMMEDIATE',
    estimatedMinutes: 10,
    instructions: [
      { type: 'text', text: 'Xác định biên độ dao động từ đồ thị li độ theo thời gian.' },
    ],
    questionKeys: ['phys-shm-graph'],
  },
  // Sinh học
  {
    courseSlug: 'sinh-hoc-te-bao-va-co-the',
    lessonSlug: 'cau-truc-te-bao-nhan-thuc',
    title: 'Gắn nhãn sơ đồ Tế bào nhân thực',
    activityType: 'PRACTICE',
    feedbackMode: 'IMMEDIATE',
    estimatedMinutes: 10,
    instructions: [
      { type: 'text', text: 'Gắn đúng tên bào quan cho các vị trí trên sơ đồ tế bào.' },
    ],
    questionKeys: ['bio-cell-label'],
  },
  {
    courseSlug: 'di-truyen-hoc-va-tien-hoa',
    lessonSlug: 'nhan-doi-dna-va-phien-ma',
    title: 'Trình tự Sinh học phân tử & Phiên mã mRNA',
    activityType: 'PRACTICE',
    feedbackMode: 'IMMEDIATE',
    estimatedMinutes: 12,
    instructions: [
      { type: 'text', text: 'Sắp xếp quá trình truyền thông tin di truyền và viết đoạn trình tự mRNA.' },
    ],
    questionKeys: ['bio-dna-ord', 'bio-mrna-fib'],
  },
];

export function seedP3QuestionBankAndActivities(db: EduQuestDatabase): void {
  const existingCount = db.prepare('SELECT COUNT(*) AS count FROM questions').get() as {
    count: number;
  };
  if (existingCount.count > 0) {
    return;
  }

  const subjects = db.prepare('SELECT id, slug FROM subjects').all() as Array<{
    id: string;
    slug: string;
  }>;
  const subjectBySlug = new Map(subjects.map((s) => [s.slug, s.id]));

  const questionRepo = new QuestionRepository(db);
  const createdQuestionsByKey = new Map<string, { id: string; versionId: string }>();

  for (const spec of SEED_QUESTIONS) {
    const subjectId = subjectBySlug.get(spec.subjectSlug);
    if (!subjectId) continue;

    const mergedRule: GradingRuleDTO = {
      ...DEFAULT_GRADING_RULE,
      ...(spec.gradingRule ?? {}),
    };

    const created = questionRepo.createQuestion({
      subjectId,
      topic: spec.topic,
      difficulty: spec.difficulty,
      questionType: spec.questionType,
      publicationStatus: 'PUBLISHED',
      tags: spec.tags,
      content: spec.content,
      answerKey: spec.answerKey,
      gradingRule: mergedRule,
      explanation: spec.explanation,
      changeNote: 'Dữ liệu chuẩn P3 ban đầu',
      createdByUserId: null,
    });

    createdQuestionsByKey.set(spec.key, {
      id: created.id,
      versionId: created.currentVersionId,
    });
  }

  const findLessonStmt = db.prepare(`
    SELECT l.id
    FROM lessons l
    INNER JOIN units u ON u.id = l.unit_id
    INNER JOIN courses c ON c.id = u.course_id
    WHERE c.slug = ? AND l.slug = ?
    LIMIT 1
  `);

  for (const actSpec of SEED_ACTIVITIES) {
    const lessonRow = findLessonStmt.get(actSpec.courseSlug, actSpec.lessonSlug) as
      | { id: string }
      | undefined;
    if (!lessonRow) continue;

    const activity = questionRepo.createLessonActivity({
      lessonId: lessonRow.id,
      title: actSpec.title,
      activityType: actSpec.activityType,
      feedbackMode: actSpec.feedbackMode,
      instructions: actSpec.instructions,
      sortOrder: 1,
      estimatedMinutes: actSpec.estimatedMinutes,
      publicationStatus: 'PUBLISHED',
    });

    actSpec.questionKeys.forEach((qKey, idx) => {
      const qRef = createdQuestionsByKey.get(qKey);
      if (!qRef) return;
      questionRepo.attachQuestionToActivity({
        activityId: activity.id,
        questionId: qRef.id,
        questionVersionId: qRef.versionId,
        sortOrder: idx + 1,
        weightOverride: null,
        isRequired: true,
      });
    });
  }
}
