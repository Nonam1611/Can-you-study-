import type {
  CosmeticVisualConfig,
  EquippedCosmeticDTO,
  EquippedCosmeticsLoadoutDTO,
  RewardItemDTO,
  RewardRedemptionDTO,
} from '../../../shared/types.ts';
import { AppError } from '../../middleware/errorHandler.ts';
import type { GamificationRepository, RewardItemRow } from '../../repositories/gamificationRepository.ts';
import type { CoinService } from './coinService.ts';
import type { HeartService } from './heartService.ts';

function safeVisual(raw: string): CosmeticVisualConfig {
  try {
    return JSON.parse(raw) as CosmeticVisualConfig;
  } catch {
    return {};
  }
}

export class RewardService {
  private readonly repo: GamificationRepository;
  private readonly coinService: CoinService;
  private readonly heartService: HeartService;

  constructor(
    repo: GamificationRepository,
    coinService: CoinService,
    heartService: HeartService,
  ) {
    this.repo = repo;
    this.coinService = coinService;
    this.heartService = heartService;
  }

  getEquippedLoadout(userId: string): EquippedCosmeticsLoadoutDTO {
    const profile = this.repo.getUserProfile(userId);
    const owned = this.repo.listUserOwnedCosmetics(userId);
    const byId = new Map<string, EquippedCosmeticDTO>(owned.map((c) => [c.itemId, c]));

    return {
      avatarFrame: profile.equipped_avatar_frame_id
        ? byId.get(profile.equipped_avatar_frame_id) ?? null
        : null,
      profileBadge: profile.equipped_badge_id
        ? byId.get(profile.equipped_badge_id) ?? null
        : null,
      lessonTheme: profile.equipped_lesson_theme_id
        ? byId.get(profile.equipped_lesson_theme_id) ?? null
        : null,
    };
  }

  private checkPurchaseEligibility(
    userId: string,
    item: RewardItemRow,
    redemptions: RewardRedemptionDTO[],
    nowMs: number = Date.now(),
  ): { canPurchase: boolean; reason: string | null; ownedCount: number } {
    const policy = this.repo.getPolicy();
    const profile = this.repo.getUserProfile(userId);
    const itemRedemptions = redemptions.filter(
      (r) => r.rewardItemId === item.id && r.status !== 'CANCELLED',
    );
    const ownedCount = itemRedemptions.length;

    if (!item.is_active) {
      return { canPurchase: false, reason: 'Vật phẩm tạm ngừng mở đổi.', ownedCount };
    }
    if (item.max_per_user !== null && ownedCount >= item.max_per_user) {
      return { canPurchase: false, reason: 'Đã sở hữu', ownedCount };
    }
    if (item.item_type === 'STREAK_FREEZE' && profile.streak_freeze_count >= policy.streakFreezeMaxInventory) {
      return {
        canPurchase: false,
        reason: `Kho đóng băng đã đạt tối đa (${policy.streakFreezeMaxInventory}).`,
        ownedCount,
      };
    }
    if (item.item_type === 'HEART_REFILL') {
      const heartState = this.heartService.reconcileAndGetHeartState(userId, nowMs);
      if (heartState.currentHearts >= heartState.maxHearts) {
        return { canPurchase: false, reason: 'Tim hiện đã đầy.', ownedCount };
      }
    }
    if (item.cooldown_hours > 0 && itemRedemptions.length > 0) {
      const latestMs = new Date(itemRedemptions[0].redeemedAt).getTime();
      const cooldownMs = item.cooldown_hours * 3600 * 1000;
      if (Number.isFinite(latestMs) && nowMs - latestMs < cooldownMs) {
        const hoursLeft = Math.ceil((cooldownMs - (nowMs - latestMs)) / 3600000);
        return {
          canPurchase: false,
          reason: `Cần chờ thêm ${hoursLeft} giờ để đổi lại.`,
          ownedCount,
        };
      }
    }
    if (profile.coin_balance < item.cost_coins) {
      return {
        canPurchase: false,
        reason: `Thiếu ${item.cost_coins - profile.coin_balance} Xu`,
        ownedCount,
      };
    }

    return { canPurchase: true, reason: null, ownedCount };
  }

  listShopForUser(userId: string): RewardItemDTO[] {
    const items = this.repo.listRewardItemRows(false);
    const redemptions = this.repo.listUserRedemptions(userId);
    const profile = this.repo.getUserProfile(userId);
    const equippedIds = new Set(
      [
        profile.equipped_avatar_frame_id,
        profile.equipped_badge_id,
        profile.equipped_lesson_theme_id,
      ].filter(Boolean),
    );

    return items.map((row) => {
      const check = this.checkPurchaseEligibility(userId, row, redemptions);
      const isCosmetic =
        row.item_type === 'AVATAR_FRAME' ||
        row.item_type === 'PROFILE_BADGE' ||
        row.item_type === 'LESSON_THEME';

      return {
        id: row.id,
        slug: row.slug,
        title: row.title,
        description: row.description,
        itemType: row.item_type,
        costCoins: row.cost_coins,
        iconKey: row.icon_key,
        visualConfig: safeVisual(row.visual_config_json),
        maxPerUser: row.max_per_user,
        cooldownHours: row.cooldown_hours,
        isActive: row.is_active === 1,
        sortOrder: row.sort_order,
        ownedCount: check.ownedCount,
        isOwned: isCosmetic ? check.ownedCount > 0 : false,
        isEquipped: equippedIds.has(row.id),
        canPurchase: check.canPurchase,
        purchaseBlockReason: check.reason,
      };
    });
  }

  redeemItem(
    userId: string,
    itemId: string,
    options: { idempotencyKey?: string; autoEquip?: boolean } = {},
  ): {
    redemption: RewardRedemptionDTO;
    coinBalance: number;
    equipped: EquippedCosmeticsLoadoutDTO;
    hearts: ReturnType<HeartService['reconcileAndGetHeartState']>;
    streakFreezeCount: number;
  } {
    if (options.idempotencyKey) {
      const existing = this.repo.hasRedemptionIdempotencyKey(options.idempotencyKey);
      if (existing) {
        const profile = this.repo.getUserProfile(userId);
        return {
          redemption: existing,
          coinBalance: profile.coin_balance,
          equipped: this.getEquippedLoadout(userId),
          hearts: this.heartService.reconcileAndGetHeartState(userId),
          streakFreezeCount: profile.streak_freeze_count,
        };
      }
    }

    const item = this.repo.findRewardItemById(itemId);
    if (!item || item.is_active !== 1) {
      throw new AppError(404, 'REWARD_ITEM_NOT_FOUND', 'Không tìm thấy vật phẩm trong cửa hàng.');
    }

    this.repo.db.exec('BEGIN IMMEDIATE');
    try {
      const redemptions = this.repo.listUserRedemptions(userId);
      const check = this.checkPurchaseEligibility(userId, item, redemptions);
      if (!check.canPurchase) {
        throw new AppError(409, 'REWARD_PURCHASE_BLOCKED', check.reason ?? 'Không thể đổi vật phẩm.');
      }

      const txKey =
        options.idempotencyKey ?? `redeem:${userId}:${item.id}:${Date.now()}:${Math.random()}`;
      this.coinService.spendCoins({
        userId,
        sourceType: 'REWARD_SHOP',
        sourceId: item.id,
        idempotencyKey: txKey,
        amount: item.cost_coins,
        description: `Đổi vật phẩm: ${item.title}`,
        metadata: { itemType: item.item_type, slug: item.slug },
      });

      const status =
        item.item_type === 'HEART_REFILL' ? 'CONSUMED' : 'COMPLETED';
      const redemptionId = this.repo.insertRedemption({
        userId,
        rewardItemId: item.id,
        coinCost: item.cost_coins,
        quantity: 1,
        status,
        idempotencyKey: options.idempotencyKey,
      });

      if (item.item_type === 'STREAK_FREEZE') {
        const policy = this.repo.getPolicy();
        const ok = this.repo.incrementStreakFreezeCount(userId, policy.streakFreezeMaxInventory);
        if (!ok) {
          throw new AppError(409, 'FREEZE_INVENTORY_FULL', 'Kho đóng băng chuỗi đã đạt giới hạn.');
        }
      } else if (item.item_type === 'HEART_REFILL') {
        this.heartService.refillHeartsToMax(
          userId,
          `Đổi vật phẩm "${item.title}" trong cửa hàng`,
          item.id,
          options.idempotencyKey ? `heart-refill:${options.idempotencyKey}` : undefined,
        );
      } else if (
        (item.item_type === 'AVATAR_FRAME' ||
          item.item_type === 'PROFILE_BADGE' ||
          item.item_type === 'LESSON_THEME') &&
        options.autoEquip !== false
      ) {
        this.repo.setEquippedCosmetic(userId, item.item_type, item.id);
      }

      this.repo.db.exec('COMMIT');

      const profile = this.repo.getUserProfile(userId);
      const savedRedemption = this.repo
        .listUserRedemptions(userId)
        .find((r) => r.id === redemptionId)!;

      return {
        redemption: savedRedemption,
        coinBalance: profile.coin_balance,
        equipped: this.getEquippedLoadout(userId),
        hearts: this.heartService.reconcileAndGetHeartState(userId),
        streakFreezeCount: profile.streak_freeze_count,
      };
    } catch (error) {
      this.repo.db.exec('ROLLBACK');
      throw error;
    }
  }

  equipCosmetic(
    userId: string,
    input: { itemType: 'AVATAR_FRAME' | 'PROFILE_BADGE' | 'LESSON_THEME'; itemId: string | null },
  ): EquippedCosmeticsLoadoutDTO {
    this.repo.ensureUserInitialized(userId);

    if (input.itemId === null) {
      this.repo.setEquippedCosmetic(userId, input.itemType, null);
      return this.getEquippedLoadout(userId);
    }

    const owned = this.repo.listUserOwnedCosmetics(userId);
    const match = owned.find((c) => c.itemId === input.itemId && c.itemType === input.itemType);
    if (!match) {
      throw new AppError(
        403,
        'COSMETIC_NOT_OWNED',
        'Bạn cần đổi vật phẩm này trong Cửa hàng trước khi trang bị.',
      );
    }

    this.repo.setEquippedCosmetic(userId, input.itemType, input.itemId);
    return this.getEquippedLoadout(userId);
  }
}
