import { AppError } from '../../middleware/errorHandler.ts';
import type { GamificationRepository } from '../../repositories/gamificationRepository.ts';

export class CoinService {
  private readonly repo: GamificationRepository;

  constructor(repo: GamificationRepository) {
    this.repo = repo;
  }

  awardCoins(input: {
    userId: string;
    sourceType: string;
    sourceId: string;
    idempotencyKey: string;
    amount: number;
    description: string;
    metadata?: Record<string, unknown>;
  }): { awardedAmount: number; balanceAfter: number } {
    if (input.amount <= 0) {
      const profile = this.repo.getUserProfile(input.userId);
      return { awardedAmount: 0, balanceAfter: profile.coin_balance };
    }
    const res = this.repo.insertCoinTransaction({
      userId: input.userId,
      txType: 'EARN',
      sourceType: input.sourceType,
      sourceId: input.sourceId,
      idempotencyKey: input.idempotencyKey,
      amount: input.amount,
      description: input.description,
      metadata: input.metadata,
    });
    return {
      awardedAmount: res.inserted ? input.amount : 0,
      balanceAfter: res.balanceAfter,
    };
  }

  spendCoins(input: {
    userId: string;
    sourceType: string;
    sourceId: string;
    idempotencyKey: string;
    amount: number;
    description: string;
    metadata?: Record<string, unknown>;
  }): { spentAmount: number; balanceAfter: number } {
    if (input.amount < 0) {
      throw new AppError(400, 'INVALID_COIN_AMOUNT', 'Số Xu thanh toán không hợp lệ.');
    }
    if (input.amount === 0) {
      const profile = this.repo.getUserProfile(input.userId);
      return { spentAmount: 0, balanceAfter: profile.coin_balance };
    }

    const profile = this.repo.getUserProfile(input.userId);
    if (profile.coin_balance < input.amount) {
      throw new AppError(
        409,
        'INSUFFICIENT_COINS',
        `Bạn cần ${input.amount} Xu để đổi vật phẩm này (hiện có ${profile.coin_balance} Xu).`,
      );
    }

    const res = this.repo.insertCoinTransaction({
      userId: input.userId,
      txType: 'SPEND',
      sourceType: input.sourceType,
      sourceId: input.sourceId,
      idempotencyKey: input.idempotencyKey,
      amount: -input.amount,
      description: input.description,
      metadata: input.metadata,
    });

    return {
      spentAmount: res.inserted ? input.amount : 0,
      balanceAfter: res.balanceAfter,
    };
  }
}
