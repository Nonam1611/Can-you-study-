import React from 'react';
import {
  Atom,
  Award,
  BookOpen,
  Compass,
  Cpu,
  Crown,
  Flame,
  FlaskConical,
  Gem,
  Heart,
  Lock,
  Microscope,
  Moon,
  Palette,
  Rocket,
  Shield,
  Sigma,
  Snowflake,
  Sparkles,
  Sprout,
  Sun,
  Target,
  Trophy,
  Zap,
} from 'lucide-react';
import type {
  AchievementCategory,
  EquippedCosmeticDTO,
  RewardItemType,
} from '../shared/types.ts';

export const ACHIEVEMENT_CATEGORY_LABELS: Record<AchievementCategory, string> = {
  LEARNING: 'Học tập',
  MASTERY: 'Thành thạo',
  STREAK: 'Chuỗi ngày',
  EXPLORER: 'Khám phá môn',
  MILESTONE: 'Cột mốc',
};

export const REWARD_TYPE_LABELS: Record<RewardItemType, string> = {
  STREAK_FREEZE: 'Bảo vệ chuỗi',
  HEART_REFILL: 'Phục hồi tim',
  AVATAR_FRAME: 'Khung đại diện',
  PROFILE_BADGE: 'Huy hiệu hồ sơ',
  LESSON_THEME: 'Chủ đề bài học',
};

export const TIMEZONE_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'Asia/Ho_Chi_Minh', label: 'Việt Nam (Asia/Ho_Chi_Minh, UTC+7)' },
  { value: 'Asia/Bangkok', label: 'Đông Dương (Asia/Bangkok, UTC+7)' },
  { value: 'Asia/Tokyo', label: 'Nhật Bản (Asia/Tokyo, UTC+9)' },
  { value: 'Asia/Singapore', label: 'Singapore (Asia/Singapore, UTC+8)' },
  { value: 'Europe/London', label: 'Anh Quốc (Europe/London)' },
  { value: 'America/Los_Angeles', label: 'Bờ Tây Hoa Kỳ (America/Los_Angeles)' },
  { value: 'UTC', label: 'Giờ chuẩn Quốc tế (UTC)' },
];

export function formatCountdownSeconds(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || seconds <= 0) return '00:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function resolveAvatarFrameClass(frame?: EquippedCosmeticDTO | null): string {
  if (!frame?.visualConfig?.ringClass) {
    return 'ring-2 ring-slate-200 dark:ring-slate-700';
  }
  return frame.visualConfig.ringClass;
}

export function resolveLessonThemeSurface(theme?: EquippedCosmeticDTO | null): string {
  if (!theme?.visualConfig?.surfaceClass) {
    return '';
  }
  return theme.visualConfig.surfaceClass;
}

const ICON_MAP: Record<
  string,
  React.ComponentType<{ className?: string; style?: React.CSSProperties }>
> = {
  rocket: Rocket,
  book: BookOpen,
  trophy: Trophy,
  target: Target,
  sparkles: Sparkles,
  flame: Flame,
  zap: Zap,
  flask: FlaskConical,
  sigma: Sigma,
  atom: Atom,
  microscope: Microscope,
  crown: Crown,
  gem: Gem,
  snowflake: Snowflake,
  heart: Heart,
  shield: Shield,
  compass: Compass,
  palette: Palette,
  moon: Moon,
  sun: Sun,
  lock: Lock,
  sprout: Sprout,
  cpu: Cpu,
  award: Award,
};

export function GamificationIcon({
  iconKey,
  className = 'h-5 w-5',
  style,
}: {
  iconKey: string;
  className?: string;
  style?: React.CSSProperties;
}) {
  const IconComponent = ICON_MAP[iconKey] ?? Award;
  return React.createElement(IconComponent, { className, style });
}
