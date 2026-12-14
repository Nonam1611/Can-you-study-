import { validateStudentAnswerShape } from './questionRegistry.ts';
import {
  areMathExpressionsEquivalent,
  convertUnitValue,
  parseNumericValue,
  validateChemicalEquationAnswer,
} from './scienceMathEngine.ts';
import type {
  GradingRuleDTO,
  QuestionAnswerKey,
  QuestionContentPayload,
  QuestionType,
  StudentAnswerPayload,
} from './types.ts';

export interface ValidationOutcome {
  validInput: boolean;
  isCorrect: boolean;
  partialRatio: number; // 0 .. 1
  requiresManualReview: boolean;
  diagnosticCode: string;
  diagnosticMessage: string;
}

export interface ValidatableQuestionSpec {
  questionType: QuestionType;
  content: QuestionContentPayload;
  answerKey: QuestionAnswerKey;
  gradingRule: GradingRuleDTO;
}

function normalizeText(raw: string, caseSensitive: boolean, trimWhitespace: boolean): string {
  const collapsed = trimWhitespace ? raw.trim().replace(/\s+/g, ' ') : raw;
  return caseSensitive ? collapsed : collapsed.toLowerCase();
}

export function validateQuestionAnswer(
  spec: ValidatableQuestionSpec,
  answer: StudentAnswerPayload | null | undefined,
): ValidationOutcome {
  if (!answer) {
    return {
      validInput: false,
      isCorrect: false,
      partialRatio: 0,
      requiresManualReview: false,
      diagnosticCode: 'EMPTY_ANSWER',
      diagnosticMessage: 'Chưa có câu trả lời cho câu hỏi này.',
    };
  }

  const shapeCheck = validateStudentAnswerShape(spec.questionType, spec.content, answer);
  if (!shapeCheck.ok) {
    return {
      validInput: false,
      isCorrect: false,
      partialRatio: 0,
      requiresManualReview: false,
      diagnosticCode: 'INVALID_INPUT',
      diagnosticMessage: shapeCheck.message ?? 'Dữ liệu câu trả lời không hợp lệ.',
    };
  }

  const { answerKey, gradingRule, content } = spec;

  switch (answer.type) {
    case 'MULTIPLE_CHOICE': {
      const correct = answer.selectedOptionId === answerKey.correctOptionId;
      return {
        validInput: true,
        isCorrect: correct,
        partialRatio: correct ? 1 : 0,
        requiresManualReview: false,
        diagnosticCode: correct ? 'EXACT_MATCH' : 'WRONG_OPTION',
        diagnosticMessage: correct
          ? 'Đã chọn đúng phương án.'
          : 'Phương án đã chọn chưa chính xác.',
      };
    }

    case 'MULTIPLE_SELECT': {
      const expected = new Set(answerKey.correctOptionIds ?? []);
      const selected = new Set(answer.selectedOptionIds);
      if (expected.size === 0) {
        return {
          validInput: true,
          isCorrect: false,
          partialRatio: 0,
          requiresManualReview: false,
          diagnosticCode: 'MISSING_KEY',
          diagnosticMessage: 'Câu hỏi chưa cấu hình đáp án.',
        };
      }
      let hits = 0;
      let wrongPicks = 0;
      for (const id of selected) {
        if (expected.has(id)) hits += 1;
        else wrongPicks += 1;
      }
      const exact = hits === expected.size && wrongPicks === 0;
      if (exact) {
        return {
          validInput: true,
          isCorrect: true,
          partialRatio: 1,
          requiresManualReview: false,
          diagnosticCode: 'EXACT_SET_MATCH',
          diagnosticMessage: 'Đã chọn đầy đủ và chính xác tất cả các phương án.',
        };
      }
      if (gradingRule.partialCreditEnabled) {
        const ratio = Math.max(0, (hits - wrongPicks) / expected.size);
        return {
          validInput: true,
          isCorrect: false,
          partialRatio: Number(ratio.toFixed(4)),
          requiresManualReview: false,
          diagnosticCode: ratio > 0 ? 'PARTIAL_SET_MATCH' : 'WRONG_SET',
          diagnosticMessage:
            ratio > 0
              ? `Đúng ${hits}/${expected.size} ý${wrongPicks > 0 ? `, chọn dư ${wrongPicks} ý chưa đúng` : ''}.`
              : 'Tập lựa chọn chưa khớp với đáp án đúng.',
        };
      }
      return {
        validInput: true,
        isCorrect: false,
        partialRatio: 0,
        requiresManualReview: false,
        diagnosticCode: 'WRONG_SET',
        diagnosticMessage: 'Cần chọn đầy đủ tất cả các phương án đúng.',
      };
    }

    case 'FILL_IN_THE_BLANK': {
      const configs = answerKey.blankAcceptedAnswers ?? [];
      if (configs.length === 0) {
        return {
          validInput: true,
          isCorrect: false,
          partialRatio: 0,
          requiresManualReview: false,
          diagnosticCode: 'MISSING_KEY',
          diagnosticMessage: 'Câu hỏi chưa cấu hình đáp án chỗ trống.',
        };
      }
      let matched = 0;
      for (const cfg of configs) {
        const rawStudent = answer.blanks[cfg.blankIndex] ?? '';
        const caseSensitive = cfg.caseSensitive ?? gradingRule.caseSensitive;
        const normStudent = normalizeText(rawStudent, caseSensitive, gradingRule.trimWhitespace);
        const isHit = cfg.accepted.some(
          (acc) => normalizeText(acc, caseSensitive, gradingRule.trimWhitespace) === normStudent,
        );
        if (isHit) matched += 1;
      }
      const exact = matched === configs.length;
      const ratio = exact
        ? 1
        : gradingRule.partialCreditEnabled
          ? Number((matched / configs.length).toFixed(4))
          : 0;
      return {
        validInput: true,
        isCorrect: exact,
        partialRatio: ratio,
        requiresManualReview: false,
        diagnosticCode: exact
          ? 'BLANKS_MATCH'
          : ratio > 0
            ? 'PARTIAL_BLANKS'
            : 'BLANKS_MISMATCH',
        diagnosticMessage: exact
          ? 'Tất cả chỗ trống đều chính xác.'
          : `Chính xác ${matched}/${configs.length} chỗ trống.`,
      };
    }

    case 'MATCHING_PAIRS': {
      const correctPairs = answerKey.correctPairs ?? {};
      const keys = Object.keys(correctPairs);
      if (keys.length === 0) {
        return {
          validInput: true,
          isCorrect: false,
          partialRatio: 0,
          requiresManualReview: false,
          diagnosticCode: 'MISSING_KEY',
          diagnosticMessage: 'Chưa có cặp đáp án chuẩn.',
        };
      }
      let matched = 0;
      for (const leftId of keys) {
        if (answer.pairs[leftId] === correctPairs[leftId]) {
          matched += 1;
        }
      }
      const exact = matched === keys.length;
      const ratio = exact
        ? 1
        : gradingRule.partialCreditEnabled
          ? Number((matched / keys.length).toFixed(4))
          : 0;
      return {
        validInput: true,
        isCorrect: exact,
        partialRatio: ratio,
        requiresManualReview: false,
        diagnosticCode: exact ? 'PAIRS_MATCH' : ratio > 0 ? 'PARTIAL_PAIRS' : 'PAIRS_MISMATCH',
        diagnosticMessage: exact
          ? 'Đã ghép đúng toàn bộ các cặp tương ứng.'
          : `Ghép đúng ${matched}/${keys.length} cặp.`,
      };
    }

    case 'ORDERING': {
      const expected = answerKey.correctOrder ?? [];
      if (expected.length === 0) {
        return {
          validInput: true,
          isCorrect: false,
          partialRatio: 0,
          requiresManualReview: false,
          diagnosticCode: 'MISSING_KEY',
          diagnosticMessage: 'Chưa có thứ tự chuẩn.',
        };
      }
      let inPlace = 0;
      for (let i = 0; i < expected.length; i += 1) {
        if (answer.orderedIds[i] === expected[i]) {
          inPlace += 1;
        }
      }
      const exact = inPlace === expected.length && answer.orderedIds.length === expected.length;
      const ratio = exact
        ? 1
        : gradingRule.partialCreditEnabled
          ? Number((inPlace / expected.length).toFixed(4))
          : 0;
      return {
        validInput: true,
        isCorrect: exact,
        partialRatio: ratio,
        requiresManualReview: false,
        diagnosticCode: exact ? 'ORDER_MATCH' : ratio > 0 ? 'PARTIAL_ORDER' : 'ORDER_MISMATCH',
        diagnosticMessage: exact
          ? 'Thứ tự các bước hoàn toàn chính xác.'
          : `Đúng vị trí ${inPlace}/${expected.length} bước.`,
      };
    }

    case 'DRAG_AND_DROP': {
      const expected = answerKey.correctPlacements ?? {};
      const itemIds = Object.keys(expected);
      if (itemIds.length === 0) {
        return {
          validInput: true,
          isCorrect: false,
          partialRatio: 0,
          requiresManualReview: false,
          diagnosticCode: 'MISSING_KEY',
          diagnosticMessage: 'Chưa cấu hình vị trí chuẩn cho các thẻ.',
        };
      }
      let matched = 0;
      for (const itemId of itemIds) {
        if (answer.placements[itemId] === expected[itemId]) {
          matched += 1;
        }
      }
      const exact = matched === itemIds.length;
      const ratio = exact
        ? 1
        : gradingRule.partialCreditEnabled
          ? Number((matched / itemIds.length).toFixed(4))
          : 0;
      return {
        validInput: true,
        isCorrect: exact,
        partialRatio: ratio,
        requiresManualReview: false,
        diagnosticCode: exact
          ? 'PLACEMENTS_MATCH'
          : ratio > 0
            ? 'PARTIAL_PLACEMENTS'
            : 'PLACEMENTS_MISMATCH',
        diagnosticMessage: exact
          ? 'Đã phân loại chính xác toàn bộ thẻ vào đúng vùng.'
          : `Đặt đúng ${matched}/${itemIds.length} thẻ.`,
      };
    }

    case 'NUMERICAL_CALCULATION': {
      const cfg = answerKey.numerical;
      if (!cfg) {
        return {
          validInput: true,
          isCorrect: false,
          partialRatio: 0,
          requiresManualReview: false,
          diagnosticCode: 'MISSING_KEY',
          diagnosticMessage: 'Câu hỏi tính toán chưa cấu hình đáp số.',
        };
      }
      const parsed = parseNumericValue(answer.rawValue);
      if (!parsed.ok || parsed.value === undefined) {
        return {
          validInput: false,
          isCorrect: false,
          partialRatio: 0,
          requiresManualReview: false,
          diagnosticCode: 'INVALID_NUMBER',
          diagnosticMessage: parsed.error ?? 'Giá trị số không hợp lệ.',
        };
      }

      const targetUnit = cfg.acceptedUnit ?? gradingRule.acceptedUnit ?? undefined;
      const unitRequired = cfg.unitRequired ?? gradingRule.unitRequired;
      let studentValue = parsed.value;

      if (targetUnit) {
        const providedUnit = answer.unit?.trim();
        if (!providedUnit) {
          if (unitRequired) {
            return {
              validInput: true,
              isCorrect: false,
              partialRatio: 0,
              requiresManualReview: false,
              diagnosticCode: 'MISSING_UNIT',
              diagnosticMessage: `Cần nhập hoặc chọn đơn vị đo (đơn vị chuẩn: ${targetUnit}).`,
            };
          }
        } else {
          const conv = convertUnitValue(studentValue, providedUnit, targetUnit);
          if (!conv.ok || conv.convertedValue === undefined) {
            return {
              validInput: true,
              isCorrect: false,
              partialRatio: 0,
              requiresManualReview: false,
              diagnosticCode: 'INCOMPATIBLE_UNIT',
              diagnosticMessage: `Đơn vị "${providedUnit}" không tương thích với đơn vị chuẩn "${targetUnit}".`,
            };
          }
          studentValue = conv.convertedValue;
        }
      }

      const absTol = cfg.toleranceAbs ?? gradingRule.toleranceAbs ?? 0.01;
      const relTol = cfg.toleranceRel ?? gradingRule.toleranceRel ?? 0.02;
      const diff = Math.abs(studentValue - cfg.targetValue);
      const allowedDiff = Math.max(absTol, Math.abs(cfg.targetValue) * relTol);

      if (diff > allowedDiff) {
        return {
          validInput: true,
          isCorrect: false,
          partialRatio: 0,
          requiresManualReview: false,
          diagnosticCode: 'NUMERICAL_OUT_OF_TOLERANCE',
          diagnosticMessage: `Giá trị tính được (${studentValue}${targetUnit ? ` ${targetUnit}` : ''}) nằm ngoài sai số cho phép.`,
        };
      }

      const reqSigFigs = cfg.significantFigures ?? gradingRule.significantFigures;
      if (reqSigFigs && reqSigFigs > 0 && parsed.sigFigs !== undefined) {
        if (parsed.sigFigs !== reqSigFigs) {
          return {
            validInput: true,
            isCorrect: false,
            partialRatio: gradingRule.partialCreditEnabled ? 0.5 : 0,
            requiresManualReview: false,
            diagnosticCode: 'SIGFIG_MISMATCH',
            diagnosticMessage: `Giá trị nằm trong khoảng đúng nhưng cần làm tròn đúng ${reqSigFigs} chữ số có nghĩa (bạn nhập ${parsed.sigFigs}).`,
          };
        }
      }

      return {
        validInput: true,
        isCorrect: true,
        partialRatio: 1,
        requiresManualReview: false,
        diagnosticCode: 'NUMERICAL_MATCH',
        diagnosticMessage: 'Kết quả tính toán và đơn vị chính xác trong giới hạn sai số.',
      };
    }

    case 'EQUATION_COMPLETION': {
      const cfg = answerKey.equation;
      if (!cfg || cfg.acceptedExpressions.length === 0) {
        return {
          validInput: true,
          isCorrect: false,
          partialRatio: 0,
          requiresManualReview: false,
          diagnosticCode: 'MISSING_KEY',
          diagnosticMessage: 'Câu hỏi phương trình chưa cấu hình biểu thức chuẩn.',
        };
      }
      if (cfg.mode === 'CHEM') {
        const res = validateChemicalEquationAnswer(
          answer.expression,
          cfg.acceptedExpressions,
          cfg.requireReducedStoichiometry ?? true,
        );
        return {
          validInput: res.ok,
          isCorrect: res.matched,
          partialRatio: res.matched ? 1 : 0,
          requiresManualReview: false,
          diagnosticCode: res.diagnosticCode,
          diagnosticMessage: res.diagnosticMessage,
        };
      }

      const mathRes = areMathExpressionsEquivalent(
        answer.expression,
        cfg.acceptedExpressions,
        cfg.variables,
      );
      return {
        validInput: mathRes.ok,
        isCorrect: mathRes.matched,
        partialRatio: mathRes.matched ? 1 : 0,
        requiresManualReview: false,
        diagnosticCode: mathRes.matched
          ? 'MATH_EQUIVALENT'
          : mathRes.ok
            ? 'MATH_NOT_EQUIVALENT'
            : 'INVALID_MATH_SYNTAX',
        diagnosticMessage:
          mathRes.error ??
          (mathRes.matched
            ? 'Biểu thức toán học tương đương chính xác.'
            : 'Biểu thức chưa tương đương với đáp án chuẩn.'),
      };
    }

    case 'IMAGE_BASED': {
      const expected = new Set(answerKey.correctRegionIds ?? []);
      const selected = new Set(answer.selectedRegionIds);
      let hits = 0;
      let wrong = 0;
      for (const id of selected) {
        if (expected.has(id)) hits += 1;
        else wrong += 1;
      }
      const exact = expected.size > 0 && hits === expected.size && wrong === 0;
      const ratio = exact
        ? 1
        : gradingRule.partialCreditEnabled && expected.size > 0
          ? Math.max(0, Number(((hits - wrong) / expected.size).toFixed(4)))
          : 0;
      return {
        validInput: true,
        isCorrect: exact,
        partialRatio: ratio,
        requiresManualReview: false,
        diagnosticCode: exact ? 'REGION_MATCH' : ratio > 0 ? 'PARTIAL_REGION' : 'REGION_MISMATCH',
        diagnosticMessage: exact
          ? 'Đã chọn chính xác vùng khoa học trên hình minh họa.'
          : 'Vùng được chọn chưa khớp hoàn toàn với yêu cầu.',
      };
    }

    case 'GRAPH_INTERPRETATION': {
      const mode = content.graphAnswerMode ?? 'CHOICE';
      if (mode === 'CHOICE') {
        const correct = answer.selectedOptionId === answerKey.correctOptionId;
        return {
          validInput: true,
          isCorrect: correct,
          partialRatio: correct ? 1 : 0,
          requiresManualReview: false,
          diagnosticCode: correct ? 'GRAPH_CHOICE_MATCH' : 'GRAPH_CHOICE_MISMATCH',
          diagnosticMessage: correct
            ? 'Nhận định từ đồ thị hoàn toàn chính xác.'
            : 'Nhận định về đồ thị chưa chính xác.',
        };
      }

      if (mode === 'NUMERICAL' && answerKey.graphNumerical) {
        const parsed = parseNumericValue(answer.rawValue ?? '');
        if (!parsed.ok || parsed.value === undefined) {
          return {
            validInput: false,
            isCorrect: false,
            partialRatio: 0,
            requiresManualReview: false,
            diagnosticCode: 'INVALID_GRAPH_NUMBER',
            diagnosticMessage: parsed.error ?? 'Giá trị đọc từ đồ thị không hợp lệ.',
          };
        }
        const tol = answerKey.graphNumerical.toleranceAbs ?? gradingRule.toleranceAbs ?? 0.05;
        const ok = Math.abs(parsed.value - answerKey.graphNumerical.targetValue) <= tol;
        return {
          validInput: true,
          isCorrect: ok,
          partialRatio: ok ? 1 : 0,
          requiresManualReview: false,
          diagnosticCode: ok ? 'GRAPH_VALUE_MATCH' : 'GRAPH_VALUE_MISMATCH',
          diagnosticMessage: ok
            ? 'Đọc giá trị từ đồ thị chính xác.'
            : 'Giá trị đọc từ đồ thị nằm ngoài sai số cho phép.',
        };
      }

      if (mode === 'COORDINATE' && answerKey.graphCoordinate && answer.coordinate) {
        const dx = Math.abs(answer.coordinate.x - answerKey.graphCoordinate.x);
        const dy = Math.abs(answer.coordinate.y - answerKey.graphCoordinate.y);
        const tol = answerKey.graphCoordinate.tolerance || 0.2;
        const ok = dx <= tol && dy <= tol;
        return {
          validInput: true,
          isCorrect: ok,
          partialRatio: ok ? 1 : 0,
          requiresManualReview: false,
          diagnosticCode: ok ? 'GRAPH_COORD_MATCH' : 'GRAPH_COORD_MISMATCH',
          diagnosticMessage: ok
            ? 'Xác định tọa độ điểm trên đồ thị chính xác.'
            : 'Tọa độ điểm trên đồ thị chưa khớp sai số cho phép.',
        };
      }

      return {
        validInput: false,
        isCorrect: false,
        partialRatio: 0,
        requiresManualReview: false,
        diagnosticCode: 'INVALID_GRAPH_CONFIG',
        diagnosticMessage: 'Không thể đối chiếu dữ liệu đồ thị.',
      };
    }

    case 'SCIENTIFIC_LABELING': {
      const expected = answerKey.correctLabels ?? {};
      const hotspotIds = Object.keys(expected);
      if (hotspotIds.length === 0) {
        return {
          validInput: true,
          isCorrect: false,
          partialRatio: 0,
          requiresManualReview: false,
          diagnosticCode: 'MISSING_KEY',
          diagnosticMessage: 'Chưa cấu hình nhãn chuẩn cho sơ đồ.',
        };
      }
      let matched = 0;
      for (const hid of hotspotIds) {
        if (answer.labels[hid] === expected[hid]) {
          matched += 1;
        }
      }
      const exact = matched === hotspotIds.length;
      const ratio = exact
        ? 1
        : gradingRule.partialCreditEnabled
          ? Number((matched / hotspotIds.length).toFixed(4))
          : 0;
      return {
        validInput: true,
        isCorrect: exact,
        partialRatio: ratio,
        requiresManualReview: false,
        diagnosticCode: exact ? 'LABELS_MATCH' : ratio > 0 ? 'PARTIAL_LABELS' : 'LABELS_MISMATCH',
        diagnosticMessage: exact
          ? 'Đã gắn đúng nhãn cho toàn bộ sơ đồ khoa học.'
          : `Đúng ${matched}/${hotspotIds.length} nhãn trên sơ đồ.`,
      };
    }

    case 'SHORT_WRITTEN_ANSWER': {
      const cfg = answerKey.shortAnswer;
      if (!cfg) {
        return {
          validInput: true,
          isCorrect: false,
          partialRatio: 0,
          requiresManualReview: true,
          diagnosticCode: 'PENDING_MANUAL_REVIEW',
          diagnosticMessage: 'Câu trả lời tự luận đã được lưu và chờ giáo viên đánh giá theo rubric.',
        };
      }
      const caseSensitive = cfg.caseSensitive ?? gradingRule.caseSensitive;
      const normStudent = normalizeText(answer.text, caseSensitive, gradingRule.trimWhitespace);

      if (
        cfg.acceptedAnswers.some(
          (acc) => normalizeText(acc, caseSensitive, gradingRule.trimWhitespace) === normStudent,
        )
      ) {
        return {
          validInput: true,
          isCorrect: true,
          partialRatio: 1,
          requiresManualReview: false,
          diagnosticCode: 'SHORT_ANSWER_EXACT',
          diagnosticMessage: 'Câu trả lời khớp chính xác với đáp án chuẩn.',
        };
      }

      const keywords = cfg.requiredKeywords ?? [];
      if (keywords.length > 0) {
        let kwMatched = 0;
        for (const kw of keywords) {
          const normKw = normalizeText(kw, caseSensitive, gradingRule.trimWhitespace);
          if (normKw && normStudent.includes(normKw)) {
            kwMatched += 1;
          }
        }
        if (kwMatched === keywords.length) {
          return {
            validInput: true,
            isCorrect: true,
            partialRatio: 1,
            requiresManualReview: false,
            diagnosticCode: 'SHORT_ANSWER_KEYWORDS_MATCH',
            diagnosticMessage: 'Câu trả lời nêu đủ các từ khóa khoa học trọng tâm.',
          };
        }
        if (kwMatched > 0 && gradingRule.partialCreditEnabled && !cfg.manualReviewWhenNoMatch) {
          const ratio = Number((kwMatched / keywords.length).toFixed(4));
          return {
            validInput: true,
            isCorrect: false,
            partialRatio: ratio,
            requiresManualReview: false,
            diagnosticCode: 'SHORT_ANSWER_PARTIAL',
            diagnosticMessage: `Đề cập ${kwMatched}/${keywords.length} ý trọng tâm theo đáp án.`,
          };
        }
      }

      if (cfg.manualReviewWhenNoMatch) {
        return {
          validInput: true,
          isCorrect: false,
          partialRatio: 0,
          requiresManualReview: true,
          diagnosticCode: 'PENDING_MANUAL_REVIEW',
          diagnosticMessage:
            'Câu trả lời tự luận đã được ghi nhận vào hàng đợi để giáo viên chấm theo rubric.',
        };
      }

      return {
        validInput: true,
        isCorrect: false,
        partialRatio: 0,
        requiresManualReview: false,
        diagnosticCode: 'SHORT_ANSWER_MISMATCH',
        diagnosticMessage: 'Câu trả lời chưa đầy đủ từ khóa khoa học theo yêu cầu.',
      };
    }
  }
}
