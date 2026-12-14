import crypto from 'node:crypto';
import type {
  AchievementCategory,
  AchievementCriteriaType,
  CosmeticVisualConfig,
  RewardItemType,
} from '../../shared/types.ts';
import type { EduQuestDatabase } from './database.ts';

interface SeedLevel {
  level: number;
  minXp: number;
  title: string;
  badgeKey: string;
  coinBonus: number;
}

const SEED_LEVELS: SeedLevel[] = [
  { level: 1, minXp: 0, title: 'Tập sự Khoa học', badgeKey: 'sprout', coinBonus: 0 },
  { level: 2, minXp: 60, title: 'Người Quan sát', badgeKey: 'compass', coinBonus: 15 },
  { level: 3, minXp: 150, title: 'Thực nghiệm Viên', badgeKey: 'flask', coinBonus: 20 },
  { level: 4, minXp: 280, title: 'Nhà Phân tích Trẻ', badgeKey: 'atom', coinBonus: 25 },
  { level: 5, minXp: 460, title: 'Kỹ sư Tri thức', badgeKey: 'cpu', coinBonus: 35 },
  { level: 6, minXp: 700, title: 'Học giả Tự nhiên', badgeKey: 'microscope', coinBonus: 45 },
  { level: 7, minXp: 1000, title: 'Chuyên gia Phòng Lab', badgeKey: 'sparkles', coinBonus: 60 },
  { level: 8, minXp: 1400, title: 'Nhà Nghiên cứu Xuất sắc', badgeKey: 'award', coinBonus: 75 },
  { level: 9, minXp: 1900, title: 'Bậc thầy Khoa học', badgeKey: 'flame', coinBonus: 90 },
  { level: 10, minXp: 2500, title: 'Viện sĩ EduQuest', badgeKey: 'crown', coinBonus: 120 },
];

interface SeedAchievement {
  slug: string;
  title: string;
  description: string;
  category: AchievementCategory;
  iconKey: string;
  criteriaType: AchievementCriteriaType;
  criteriaTarget: number;
  criteriaMeta?: Record<string, unknown>;
  rewardXp: number;
  rewardCoins: number;
  isHidden?: boolean;
  sortOrder: number;
}

const SEED_ACHIEVEMENTS: SeedAchievement[] = [
  {
    slug: 'khoi-dong-hanh-trinh',
    title: 'Khởi động Hành trình',
    description: 'Hoàn thành bài học đầu tiên trên EduQuest với kết quả đạt yêu cầu.',
    category: 'LEARNING',
    iconKey: 'rocket',
    criteriaType: 'LESSONS_COMPLETED',
    criteriaTarget: 1,
    rewardXp: 20,
    rewardCoins: 15,
    sortOrder: 1,
  },
  {
    slug: 'nguoi-ham-hoc-ben-bi',
    title: 'Người Ham học Bền bỉ',
    description: 'Hoàn thành tổng cộng 5 bài học khoa học.',
    category: 'LEARNING',
    iconKey: 'book',
    criteriaType: 'LESSONS_COMPLETED',
    criteriaTarget: 5,
    rewardXp: 40,
    rewardCoins: 25,
    sortOrder: 2,
  },
  {
    slug: 'nha-chinh-phuc-tri-thuc',
    title: 'Nhà Chinh phục Tri thức',
    description: 'Hoàn thành tổng cộng 15 bài học trên các môn khoa học.',
    category: 'LEARNING',
    iconKey: 'trophy',
    criteriaType: 'LESSONS_COMPLETED',
    criteriaTarget: 15,
    rewardXp: 80,
    rewardCoins: 50,
    sortOrder: 3,
  },
  {
    slug: 'chuan-muc-thanh-thao',
    title: 'Chuẩn mực Thành thạo',
    description: 'Đạt trạng thái Thành thạo (≥90%) ở ít nhất 3 bài học tương tác.',
    category: 'MASTERY',
    iconKey: 'target',
    criteriaType: 'LESSONS_MASTERED',
    criteriaTarget: 3,
    rewardXp: 50,
    rewardCoins: 30,
    sortOrder: 4,
  },
  {
    slug: 'do-chinh-xac-tuyet-doi',
    title: 'Độ chính xác Tuyệt đối',
    description: 'Hoàn thành một phiên bài học tương tác với độ chính xác 100%.',
    category: 'MASTERY',
    iconKey: 'sparkles',
    criteriaType: 'PERFECT_ACCURACY',
    criteriaTarget: 1,
    rewardXp: 45,
    rewardCoins: 30,
    sortOrder: 5,
  },
  {
    slug: 'ngon-lua-3-ngay',
    title: 'Ngọn lửa 3 Ngày',
    description: 'Duy trì chuỗi học tập liên tiếp 3 ngày không gián đoạn.',
    category: 'STREAK',
    iconKey: 'flame',
    criteriaType: 'STREAK_DAYS',
    criteriaTarget: 3,
    rewardXp: 35,
    rewardCoins: 20,
    sortOrder: 6,
  },
  {
    slug: 'nhip-hoc-tuan-le',
    title: 'Nhịp học Tuần lễ',
    description: 'Duy trì chuỗi học tập liên tiếp 7 ngày.',
    category: 'STREAK',
    iconKey: 'zap',
    criteriaType: 'STREAK_DAYS',
    criteriaTarget: 7,
    rewardXp: 75,
    rewardCoins: 45,
    sortOrder: 7,
  },
  {
    slug: 'nha-gia-kim-hoa-hoc',
    title: 'Nhà Giả kim Hóa học',
    description: 'Hoàn thành 3 bài học thuộc bộ môn Hóa học.',
    category: 'EXPLORER',
    iconKey: 'flask',
    criteriaType: 'SUBJECT_LESSONS_COMPLETED',
    criteriaTarget: 3,
    criteriaMeta: { subjectSlug: 'hoa-hoc' },
    rewardXp: 45,
    rewardCoins: 25,
    sortOrder: 8,
  },
  {
    slug: 'kien-truc-su-toan-hoc',
    title: 'Kiến trúc sư Toán học',
    description: 'Hoàn thành 2 bài học thuộc bộ môn Toán học.',
    category: 'EXPLORER',
    iconKey: 'sigma',
    criteriaType: 'SUBJECT_LESSONS_COMPLETED',
    criteriaTarget: 2,
    criteriaMeta: { subjectSlug: 'toan-hoc' },
    rewardXp: 40,
    rewardCoins: 25,
    sortOrder: 9,
  },
  {
    slug: 'nha-co-hoc-vat-li',
    title: 'Nhà Cơ học Vật lí',
    description: 'Hoàn thành 2 bài học thuộc bộ môn Vật lí.',
    category: 'EXPLORER',
    iconKey: 'atom',
    criteriaType: 'SUBJECT_LESSONS_COMPLETED',
    criteriaTarget: 2,
    criteriaMeta: { subjectSlug: 'vat-li' },
    rewardXp: 40,
    rewardCoins: 25,
    sortOrder: 10,
  },
  {
    slug: 'nha-tham-hiem-sinh-hoc',
    title: 'Nhà Thám hiểm Sinh học',
    description: 'Hoàn thành 2 bài học thuộc bộ môn Sinh học.',
    category: 'EXPLORER',
    iconKey: 'microscope',
    criteriaType: 'SUBJECT_LESSONS_COMPLETED',
    criteriaTarget: 2,
    criteriaMeta: { subjectSlug: 'sinh-hoc' },
    rewardXp: 40,
    rewardCoins: 25,
    sortOrder: 11,
  },
  {
    slug: 'vuot-nguong-cap-5',
    title: 'Chạm mốc Kỹ sư Tri thức',
    description: 'Đạt Cấp độ 5 trên hành trình tích lũy XP khoa học.',
    category: 'MILESTONE',
    iconKey: 'crown',
    criteriaType: 'LEVEL_REACHED',
    criteriaTarget: 5,
    rewardXp: 60,
    rewardCoins: 40,
    sortOrder: 12,
  },
  {
    slug: 'bi-mat-phong-thi-nghiem',
    title: 'Chủ nhân Phòng thí nghiệm',
    description: 'Sở hữu vật phẩm đầu tiên từ Cửa hàng Phần thưởng EduQuest.',
    category: 'MILESTONE',
    iconKey: 'gem',
    criteriaType: 'REWARDS_REDEEMED',
    criteriaTarget: 1,
    rewardXp: 30,
    rewardCoins: 15,
    isHidden: true,
    sortOrder: 13,
  },
  {
    slug: 'tinh-hoa-toan-dien',
    title: 'Tinh hoa Toàn diện',
    description: 'Hoàn thành trọn vẹn một khóa học khoa học bất kỳ.',
    category: 'MILESTONE',
    iconKey: 'award',
    criteriaType: 'COURSES_COMPLETED',
    criteriaTarget: 1,
    rewardXp: 150,
    rewardCoins: 80,
    isHidden: true,
    sortOrder: 14,
  },
];

interface SeedRewardItem {
  slug: string;
  title: string;
  description: string;
  itemType: RewardItemType;
  costCoins: number;
  iconKey: string;
  visualConfig: CosmeticVisualConfig;
  maxPerUser: number | null;
  cooldownHours: number;
  sortOrder: number;
}

const SEED_REWARD_ITEMS: SeedRewardItem[] = [
  {
    slug: 'dong-bang-chuoi',
    title: 'Đóng băng Chuỗi',
    description: 'Tự động bảo vệ chuỗi học tập khi bạn bỏ lỡ trọn 1 ngày (tối đa lưu 5 thẻ trong kho).',
    itemType: 'STREAK_FREEZE',
    costCoins: 50,
    iconKey: 'snowflake',
    visualConfig: {
      accentHex: '#0284C7',
      patternLabel: 'Khiên Băng Bảo Vệ',
    },
    maxPerUser: null,
    cooldownHours: 0,
    sortOrder: 1,
  },
  {
    slug: 'hoi-day-tim',
    title: 'Hồi đầy Tim Học tập',
    description: 'Khôi phục ngay lập tức toàn bộ số tim về mức tối đa để tiếp tục nhận đủ 100% XP.',
    itemType: 'HEART_REFILL',
    costCoins: 35,
    iconKey: 'heart',
    visualConfig: {
      accentHex: '#E11D48',
      patternLabel: 'Phục hồi Tức thì',
    },
    maxPerUser: null,
    cooldownHours: 0,
    sortOrder: 2,
  },
  {
    slug: 'khung-ngoc-luc-bao',
    title: 'Khung Avatar Ngọc Lục Bảo',
    description: 'Viền đại diện phát sáng sắc xanh ngọc lục bảo đặc trưng của phòng Lab EduQuest.',
    itemType: 'AVATAR_FRAME',
    costCoins: 40,
    iconKey: 'shield',
    visualConfig: {
      ringClass: 'ring-4 ring-emerald-500 ring-offset-2 ring-offset-white dark:ring-offset-slate-900',
      accentHex: '#10B981',
      patternLabel: 'Emerald Lab',
    },
    maxPerUser: 1,
    cooldownHours: 0,
    sortOrder: 3,
  },
  {
    slug: 'khung-luong-tu-lam',
    title: 'Khung Avatar Lượng tử Lam',
    description: 'Viền ảnh đại diện sắc xanh cyan lượng tử dành cho học sinh chinh phục Vật lí & Hóa học.',
    itemType: 'AVATAR_FRAME',
    costCoins: 75,
    iconKey: 'atom',
    visualConfig: {
      ringClass: 'ring-4 ring-cyan-500 ring-offset-2 ring-offset-white dark:ring-offset-slate-900',
      accentHex: '#06B6D4',
      patternLabel: 'Quantum Cyan',
    },
    maxPerUser: 1,
    cooldownHours: 0,
    sortOrder: 4,
  },
  {
    slug: 'khung-vang-vien-si',
    title: 'Khung Avatar Hoàng kim Viện sĩ',
    description: 'Viền danh dự ánh hổ phách dành cho nhà nghiên cứu khoa học đỉnh cao.',
    itemType: 'AVATAR_FRAME',
    costCoins: 140,
    iconKey: 'crown',
    visualConfig: {
      ringClass: 'ring-4 ring-amber-400 ring-offset-2 ring-offset-white dark:ring-offset-slate-900',
      accentHex: '#F59E0B',
      patternLabel: 'Gold Laureate',
    },
    maxPerUser: 1,
    cooldownHours: 0,
    sortOrder: 5,
  },
  {
    slug: 'huy-hieu-nha-gia-kim',
    title: 'Huy hiệu Nhà Giả kim',
    description: 'Gắn danh hiệu "Nhà Giả kim" bên cạnh tên hồ sơ học tập của bạn.',
    itemType: 'PROFILE_BADGE',
    costCoins: 30,
    iconKey: 'flask',
    visualConfig: {
      accentHex: '#0891B2',
      badgeText: 'Nhà Giả kim',
    },
    maxPerUser: 1,
    cooldownHours: 0,
    sortOrder: 6,
  },
  {
    slug: 'huy-hieu-thien-van',
    title: 'Huy hiệu Nhà Thiên văn',
    description: 'Hiển thị danh hiệu "Nhà Thiên văn" trên thẻ hồ sơ cá nhân.',
    itemType: 'PROFILE_BADGE',
    costCoins: 60,
    iconKey: 'compass',
    visualConfig: {
      accentHex: '#4F46E5',
      badgeText: 'Nhà Thiên văn',
    },
    maxPerUser: 1,
    cooldownHours: 0,
    sortOrder: 7,
  },
  {
    slug: 'huy-hieu-tien-phong-stem',
    title: 'Huy hiệu Tiên phong STEM',
    description: 'Danh hiệu cao cấp thể hiện tinh thần chinh phục liên môn Toán - Lí - Hóa - Sinh.',
    itemType: 'PROFILE_BADGE',
    costCoins: 110,
    iconKey: 'sparkles',
    visualConfig: {
      accentHex: '#D97706',
      badgeText: 'Tiên phong STEM',
    },
    maxPerUser: 1,
    cooldownHours: 0,
    sortOrder: 8,
  },
  {
    slug: 'giao-dien-phong-lab-bac-ha',
    title: 'Chủ đề Bài học: Phòng Lab Bạc hà',
    description: 'Áp dụng nền không gian phòng thí nghiệm dịu mắt khi làm bài học tương tác.',
    itemType: 'LESSON_THEME',
    costCoins: 45,
    iconKey: 'palette',
    visualConfig: {
      accentHex: '#059669',
      surfaceClass: 'bg-emerald-50/70 dark:bg-emerald-950/30',
      patternLabel: 'Mint Lab',
    },
    maxPerUser: 1,
    cooldownHours: 0,
    sortOrder: 9,
  },
  {
    slug: 'giao-dien-dai-ngan-ha',
    title: 'Chủ đề Bài học: Đêm Lượng tử',
    description: 'Khung làm bài sắc xanh lam sâu lắng tăng sự tập trung cho bài toán chuyên sâu.',
    itemType: 'LESSON_THEME',
    costCoins: 85,
    iconKey: 'moon',
    visualConfig: {
      accentHex: '#2563EB',
      surfaceClass: 'bg-sky-50/75 dark:bg-sky-950/35',
      patternLabel: 'Quantum Slate',
    },
    maxPerUser: 1,
    cooldownHours: 0,
    sortOrder: 10,
  },
  {
    slug: 'giao-dien-ho-phach-co-dien',
    title: 'Chủ đề Bài học: Giấy Thảo mộc',
    description: 'Nền giấy học thuật ấm áp giúp giảm mỏi mắt trong các phiên ôn tập dài.',
    itemType: 'LESSON_THEME',
    costCoins: 95,
    iconKey: 'sun',
    visualConfig: {
      accentHex: '#D97706',
      surfaceClass: 'bg-amber-50/70 dark:bg-amber-950/25',
      patternLabel: 'Warm Parchment',
    },
    maxPerUser: 1,
    cooldownHours: 0,
    sortOrder: 11,
  },
];

export function seedP4Gamification(db: EduQuestDatabase): void {
  const now = new Date().toISOString();

  db.exec('BEGIN');
  try {
    // 1. Default gamification policy
    db.prepare(`
      INSERT OR IGNORE INTO gamification_policies (id, updated_at)
      VALUES ('default', ?)
    `).run(now);

    // 2. Seed deterministic level configs if empty
    const lvlCount = db.prepare('SELECT COUNT(*) AS count FROM level_configs').get() as {
      count: number;
    };
    if (lvlCount.count === 0) {
      const insertLevel = db.prepare(`
        INSERT OR IGNORE INTO level_configs (level, min_xp, title, badge_key, coin_bonus, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);
      for (const lvl of SEED_LEVELS) {
        insertLevel.run(lvl.level, lvl.minXp, lvl.title, lvl.badgeKey, lvl.coinBonus, now, now);
      }
    }

    // 3. Idempotently seed achievements by unique slug
    const insertAchv = db.prepare(`
      INSERT OR IGNORE INTO achievements (
        id, slug, title, description, category, icon_key,
        criteria_type, criteria_target, criteria_meta_json,
        reward_xp, reward_coins, is_hidden, is_active, sort_order, created_at, updated_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)
    `);
    for (const achv of SEED_ACHIEVEMENTS) {
      insertAchv.run(
        crypto.randomUUID(),
        achv.slug,
        achv.title,
        achv.description,
        achv.category,
        achv.iconKey,
        achv.criteriaType,
        achv.criteriaTarget,
        JSON.stringify(achv.criteriaMeta ?? {}),
        achv.rewardXp,
        achv.rewardCoins,
        achv.isHidden ? 1 : 0,
        achv.sortOrder,
        now,
        now,
      );
    }

    // 4. Idempotently seed reward shop items by unique slug
    const insertReward = db.prepare(`
      INSERT OR IGNORE INTO reward_items (
        id, slug, title, description, item_type, cost_coins, icon_key,
        visual_config_json, max_per_user, cooldown_hours, is_active, sort_order, created_at, updated_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)
    `);
    for (const item of SEED_REWARD_ITEMS) {
      insertReward.run(
        crypto.randomUUID(),
        item.slug,
        item.title,
        item.description,
        item.itemType,
        item.costCoins,
        item.iconKey,
        JSON.stringify(item.visualConfig),
        item.maxPerUser,
        item.cooldownHours,
        item.sortOrder,
        now,
        now,
      );
    }

    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
