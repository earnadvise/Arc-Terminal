import Decimal from 'decimal.js';
import {
  EXTENDED_STARKNET_DOMAIN,
  MARKET_ORDER_BUFFER,
  ORDER_TTL_MS,
  SETTLEMENT_BUFFER_MS,
  STOP_LOSS_SLIPPAGE,
  TPSL_ORDER_TTL_MS,
} from './config';
import { orderMessageHash, signHash } from './stark';

export interface ExtendedMarket {
  name: string;
  active: boolean;
  marketStats: { bidPrice: string; askPrice: string; markPrice: string };
  tradingConfig: { minOrderSize: string; minOrderSizeChange: string; minPriceChange: string; maxLeverage: string; maxPositionValue: string };
  l2Config: { collateralId: string; collateralResolution: number; syntheticId: string; syntheticResolution: number };
}

export interface SigningAccount {
  vault: number;
  publicKey: string;
  privateKey: string;
}

export interface OrderRequest {
  market: ExtendedMarket;
  side: 'BUY' | 'SELL';
  type: 'LIMIT' | 'MARKET' | 'CONDITIONAL';
  qty: string;
  /** Required for LIMIT. For MARKET it is ignored and a crossing price is derived from the book. */
  price?: string;
  reduceOnly?: boolean;
  /** Required for CONDITIONAL (stop limit): the order is sent to the book as a limit order once the trigger price is reached. */
  trigger?: { triggerPrice: string; direction: 'UP' | 'DOWN' };
  takerFeeRate: string;
  builderId: number;
  builderFee: string;
  /** Optional exit orders attached to this order. They close the position this order opens. */
  takeProfit?: { triggerPrice: string };
  stopLoss?: { triggerPrice: string };
}

const scale = (value: Decimal, resolution: number, mode: Decimal.Rounding): Decimal =>
  value.mul(resolution).toDecimalPlaces(0, mode);

const stepRound = (value: Decimal, step: string, mode: Decimal.Rounding): Decimal => {
  const s = new Decimal(step);
  return value.div(s).toDecimalPlaces(0, mode).mul(s);
};

/** Crossing limit price for a market order, rounded to the market tick. */
export function marketOrderPrice(market: ExtendedMarket, side: 'BUY' | 'SELL'): Decimal {
  const { bidPrice, askPrice, markPrice } = market.marketStats;
  const tick = market.tradingConfig.minPriceChange;
  if (side === 'BUY') {
    const base = new Decimal(askPrice || markPrice);
    return stepRound(base.mul(1 + MARKET_ORDER_BUFFER), tick, Decimal.ROUND_UP);
  }
  const base = new Decimal(bidPrice || markPrice);
  return stepRound(base.mul(1 - MARKET_ORDER_BUFFER), tick, Decimal.ROUND_DOWN);
}

interface SettlementInput {
  account: SigningAccount;
  market: ExtendedMarket;
  side: 'BUY' | 'SELL';
  qty: Decimal;
  price: Decimal;
  totalFeeRate: Decimal;
  nonce: number;
  settlementExpiry: number;
}

/** Compute the Stark amounts for one order and sign them. Used for the main order and each TP/SL leg. */
function signSettlement(input: SettlementInput) {
  const { account, market, side, qty, price, totalFeeRate, nonce, settlementExpiry } = input;
  const isBuy = side === 'BUY';
  const rounding = isBuy ? Decimal.ROUND_UP : Decimal.ROUND_DOWN;
  const { syntheticResolution, collateralResolution, syntheticId, collateralId } = market.l2Config;

  let starkSynthetic = scale(qty, syntheticResolution, rounding);
  let starkCollateral = scale(qty.mul(price), collateralResolution, rounding);
  const starkFee = scale(qty.mul(price).mul(totalFeeRate), collateralResolution, Decimal.ROUND_UP);
  if (isBuy) starkCollateral = starkCollateral.neg();
  else starkSynthetic = starkSynthetic.neg();

  const hash = orderMessageHash({
    positionId: account.vault,
    baseAssetId: syntheticId,
    baseAmount: starkSynthetic.toFixed(0),
    quoteAssetId: collateralId,
    quoteAmount: starkCollateral.toFixed(0),
    feeAssetId: collateralId,
    feeAmount: starkFee.toFixed(0),
    expiration: settlementExpiry,
    salt: nonce,
    userPublicKey: account.publicKey,
    domain: EXTENDED_STARKNET_DOMAIN,
  });
  return {
    hash,
    settlement: {
      signature: signHash(account.privateKey, hash),
      starkKey: account.publicKey,
      collateralPosition: String(account.vault),
    },
    debuggingAmounts: {
      collateralAmount: starkCollateral.toFixed(0),
      feeAmount: starkFee.toFixed(0),
      syntheticAmount: starkSynthetic.toFixed(0),
    },
  };
}

/**
 * Check that take profit and stop loss sit on the right side of the entry price.
 * A long profits above entry and stops out below it; a short is the reverse.
 */
export function validateExits(
  side: 'BUY' | 'SELL',
  entryPrice: Decimal.Value,
  takeProfit?: string,
  stopLoss?: string,
): string | null {
  const entry = new Decimal(entryPrice);
  const isLong = side === 'BUY';
  if (takeProfit) {
    const tp = new Decimal(takeProfit);
    if (!tp.gt(0)) return 'Take profit must be a positive price.';
    if (isLong ? tp.lte(entry) : tp.gte(entry)) return `Take profit must be ${isLong ? 'above' : 'below'} the entry price.`;
  }
  if (stopLoss) {
    const sl = new Decimal(stopLoss);
    if (!sl.gt(0)) return 'Stop loss must be a positive price.';
    if (isLong ? sl.gte(entry) : sl.lte(entry)) return `Stop loss must be ${isLong ? 'below' : 'above'} the entry price.`;
  }
  return null;
}

/** Build and Stark-sign the body for POST /api/v1/user/order. */
export function buildSignedOrder(account: SigningAccount, req: OrderRequest, now = Date.now()) {
  const { market, side } = req;
  const isBuy = side === 'BUY';

  const qty = stepRound(new Decimal(req.qty), market.tradingConfig.minOrderSizeChange, Decimal.ROUND_DOWN);
  if (qty.lt(market.tradingConfig.minOrderSize)) {
    throw new Error(`Minimum order size for ${market.name} is ${market.tradingConfig.minOrderSize}`);
  }

  const price =
    req.type === 'MARKET'
      ? marketOrderPrice(market, side)
      : stepRound(
          new Decimal(req.price ?? '0'),
          market.tradingConfig.minPriceChange,
          isBuy ? Decimal.ROUND_DOWN : Decimal.ROUND_UP,
        );
  if (!price.gt(0)) throw new Error('Invalid order price');
  if (req.type === 'CONDITIONAL' && !req.trigger) throw new Error('A stop limit order needs a trigger price');
  if (req.type === 'CONDITIONAL' && (req.takeProfit || req.stopLoss)) throw new Error('Take profit and stop loss cannot be attached to a stop limit order');

  const hasExits = Boolean(req.takeProfit || req.stopLoss);
  // Compare exits with where the trade will actually open: the limit price, or the current best price for a market order.
  const entryRef =
    req.type === 'MARKET'
      ? new Decimal((isBuy ? market.marketStats.askPrice : market.marketStats.bidPrice) || market.marketStats.markPrice)
      : price;
  const exitError = validateExits(side, entryRef, req.takeProfit?.triggerPrice, req.stopLoss?.triggerPrice);
  if (exitError) throw new Error(exitError);

  const totalFeeRate = new Decimal(req.takerFeeRate).plus(req.builderFee);
  const expiryMs = now + (hasExits ? TPSL_ORDER_TTL_MS : ORDER_TTL_MS);
  const settlementExpiry = Math.ceil((expiryMs + SETTLEMENT_BUFFER_MS) / 1000);
  const nonce = Math.floor(Math.random() * 2 ** 32);
  const common = { account, market, qty, totalFeeRate, nonce, settlementExpiry };

  const main = signSettlement({ ...common, side, price });

  // Exit legs are orders in the opposite direction, each signed on its own. Take profit rests at its
  // trigger price; stop loss gets a limit price a little past the trigger so it fills when price moves fast.
  const exitSide = isBuy ? 'SELL' : 'BUY';
  const tick = market.tradingConfig.minPriceChange;
  const leg = (kind: 'TP' | 'SL', triggerPrice: string) => {
    const trigger = new Decimal(triggerPrice);
    const slip = kind === 'SL' ? (isBuy ? 1 - STOP_LOSS_SLIPPAGE : 1 + STOP_LOSS_SLIPPAGE) : 1;
    const legPrice = stepRound(trigger.mul(slip), tick, exitSide === 'BUY' ? Decimal.ROUND_DOWN : Decimal.ROUND_UP);
    const signed = signSettlement({ ...common, side: exitSide, price: legPrice });
    return {
      triggerPrice: stepRound(trigger, tick, Decimal.ROUND_HALF_UP).toString(),
      triggerPriceType: 'LAST',
      price: legPrice.toString(),
      priceType: 'LIMIT',
      settlement: signed.settlement,
      debuggingAmounts: signed.debuggingAmounts,
    };
  };

  return {
    id: main.hash.toString(),
    market: market.name,
    type: req.type,
    side,
    qty: qty.toString(),
    price: price.toString(),
    postOnly: false,
    timeInForce: req.type === 'MARKET' ? 'IOC' : 'GTT',
    expiryEpochMillis: expiryMs,
    fee: req.takerFeeRate,
    selfTradeProtectionLevel: 'ACCOUNT',
    nonce: String(nonce),
    settlement: main.settlement,
    debuggingAmounts: main.debuggingAmounts,
    reduceOnly: req.reduceOnly ?? false,
    ...(req.type === 'CONDITIONAL' && req.trigger
      ? {
          trigger: {
            triggerPrice: stepRound(new Decimal(req.trigger.triggerPrice), market.tradingConfig.minPriceChange, Decimal.ROUND_HALF_UP).toString(),
            triggerPriceType: 'MARK',
            direction: req.trigger.direction,
            executionPriceType: 'LIMIT',
          },
        }
      : {}),
    ...(hasExits ? { tpSlType: 'ORDER' } : {}),
    ...(req.takeProfit ? { takeProfit: leg('TP', req.takeProfit.triggerPrice) } : {}),
    ...(req.stopLoss ? { stopLoss: leg('SL', req.stopLoss.triggerPrice) } : {}),
    builderFee: req.builderFee,
    builderId: req.builderId,
  };
}

export interface PositionExitsRequest {
  market: ExtendedMarket;
  /** Side of the position being protected. */
  positionSide: 'LONG' | 'SHORT';
  takeProfit?: { triggerPrice: string };
  stopLoss?: { triggerPrice: string };
  takerFeeRate: string;
  builderId: number;
  builderFee: string;
  /** Used only to check that the exits sit on the correct side of the price. */
  referencePrice: Decimal.Value;
}

/**
 * Build the body for take profit / stop loss on a position that is already open ("entire position" TPSL).
 * The order itself carries no amounts. Each leg is signed for the largest size a position can be,
 * so it closes the whole position whenever it triggers. Mirrors Extended's Python SDK 2.7.
 */
export function buildSignedPositionExits(account: SigningAccount, req: PositionExitsRequest, now = Date.now()) {
  const { market } = req;
  if (!req.takeProfit && !req.stopLoss) throw new Error('Enter a take profit or a stop loss price.');

  const entryIsBuy = req.positionSide === 'LONG';
  const exitSide: 'BUY' | 'SELL' = entryIsBuy ? 'SELL' : 'BUY';
  const exitError = validateExits(entryIsBuy ? 'BUY' : 'SELL', req.referencePrice, req.takeProfit?.triggerPrice, req.stopLoss?.triggerPrice);
  if (exitError) throw new Error(exitError);

  const totalFeeRate = new Decimal(req.takerFeeRate).plus(req.builderFee);
  const expiryMs = now + TPSL_ORDER_TTL_MS;
  const settlementExpiry = Math.ceil((expiryMs + SETTLEMENT_BUFFER_MS) / 1000);
  const nonce = Math.floor(Math.random() * 2 ** 32);
  const common = { account, market, totalFeeRate, nonce, settlementExpiry };
  const tick = market.tradingConfig.minPriceChange;
  const quantityPrecision = new Decimal(market.tradingConfig.minOrderSizeChange).log(10).ceil().abs().toNumber();

  const leg = (kind: 'TP' | 'SL', triggerPrice: string) => {
    const trigger = new Decimal(triggerPrice);
    const slip = kind === 'SL' ? (entryIsBuy ? 1 - STOP_LOSS_SLIPPAGE : 1 + STOP_LOSS_SLIPPAGE) : 1;
    const legPrice = stepRound(trigger.mul(slip), tick, exitSide === 'BUY' ? Decimal.ROUND_DOWN : Decimal.ROUND_UP);
    // Sized to the largest possible position, so the exit never falls short of the real position at trigger time.
    const wholePosition = new Decimal(market.tradingConfig.maxPositionValue)
      .mul(50)
      .div(legPrice)
      .toDecimalPlaces(quantityPrecision, Decimal.ROUND_FLOOR);
    const signed = signSettlement({ ...common, side: exitSide, qty: wholePosition, price: legPrice });
    return {
      triggerPrice: stepRound(trigger, tick, Decimal.ROUND_HALF_UP).toString(),
      triggerPriceType: 'LAST',
      price: legPrice.toString(),
      priceType: 'LIMIT',
      settlement: signed.settlement,
      debuggingAmounts: signed.debuggingAmounts,
    };
  };

  // The order itself has zero size and price. Its id is the hash of that empty settlement.
  const empty = signSettlement({ ...common, side: exitSide, qty: new Decimal(0), price: new Decimal(0), totalFeeRate: new Decimal(0) });

  return {
    id: empty.hash.toString(),
    market: market.name,
    type: 'TPSL',
    side: exitSide,
    qty: '0',
    price: '0',
    reduceOnly: true,
    postOnly: false,
    timeInForce: 'GTT',
    expiryEpochMillis: expiryMs,
    fee: req.takerFeeRate,
    selfTradeProtectionLevel: 'ACCOUNT',
    nonce: String(nonce),
    tpSlType: 'POSITION',
    ...(req.takeProfit ? { takeProfit: leg('TP', req.takeProfit.triggerPrice) } : {}),
    ...(req.stopLoss ? { stopLoss: leg('SL', req.stopLoss.triggerPrice) } : {}),
    debuggingAmounts: empty.debuggingAmounts,
    builderFee: req.builderFee,
    builderId: req.builderId,
  };
}

export interface AffordableQtyRequest {
  market: ExtendedMarket & { tradingConfig: ExtendedMarket['tradingConfig'] & { riskFactorConfig?: { upperBound: string; riskFactor: string }[] } };
  side: 'BUY' | 'SELL';
  type: 'LIMIT' | 'MARKET';
  limitPrice?: string;
  leverage: number;
  /** Available balance for trading, in USDC. */
  available: Decimal.Value;
  takerFeeRate: string;
  builderFee: string;
}

/**
 * The largest size Extended will accept for this order, using Extended's own order cost rule:
 * margin rate x order price x size, plus the open loss (how far the order price is past the mark price),
 * plus the maximum fee. Uses Extended's own prices, not our price feed. A small safety margin is left.
 */
export function maxAffordableQty(req: AffordableQtyRequest): Decimal {
  const { market } = req;
  const mark = new Decimal(market.marketStats.markPrice);
  const price = req.type === 'MARKET' ? marketOrderPrice(market, req.side) : new Decimal(req.limitPrice ?? mark);
  const openLossPerUnit = req.side === 'BUY' ? Decimal.max(price.minus(mark), 0) : Decimal.max(mark.minus(price), 0);
  const feePerUnit = price.mul(new Decimal(req.takerFeeRate).plus(req.builderFee));
  const budget = new Decimal(req.available).mul(0.985);
  const step = market.tradingConfig.minOrderSizeChange;

  const qtyFor = (marginRate: Decimal) => {
    const perUnit = price.mul(marginRate).plus(openLossPerUnit).plus(feePerUnit);
    return perUnit.gt(0) ? budget.div(perUnit) : new Decimal(0);
  };

  let qty = qtyFor(new Decimal(1).div(Math.max(req.leverage, 1)));
  // Very large positions fall into higher margin tiers, so check the tier for this notional.
  const tiers = market.tradingConfig.riskFactorConfig ?? [];
  const tier = tiers.find((t) => new Decimal(t.upperBound).gte(qty.mul(price)));
  if (tier && new Decimal(tier.riskFactor).gt(new Decimal(1).div(Math.max(req.leverage, 1)))) {
    qty = qtyFor(new Decimal(tier.riskFactor));
  }
  return stepRound(qty, step, Decimal.ROUND_DOWN);
}
