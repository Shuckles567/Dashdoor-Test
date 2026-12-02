import crypto from "crypto";
import mongoose from "mongoose";

import { stripe } from "../lib/stripe.js";
import CheckoutAttempt from "../models/checkoutAttempt.model.js";
import Coupon from "../models/coupon.model.js";
import GiftCard, {
  hashGiftCardCode,
  normalizeGiftCardCode,
} from "../models/giftCard.model.js";
import Order from "../models/order.model.js";
import Product from "../models/product.model.js";
import User from "../models/user.model.js";

const CURRENCY = "usd";
const MAX_DISTINCT_PRODUCTS = 50;
const MAX_QUANTITY_PER_PRODUCT = 100;
const MAX_ORDER_AMOUNT_CENTS = 100_000_000;
const MIN_STRIPE_CHARGE_CENTS = 50;
// Stripe requires expires_at to be at least 30 minutes after the Session is
// created. Use an hour so database and promotion work cannot consume that
// minimum window before the Checkout Session request reaches Stripe.
const CHECKOUT_TTL_SECONDS = 60 * 60;
const REWARD_THRESHOLD_CENTS = 20_000;
const REWARD_PERCENTAGE = 10;
const REWARD_LIFETIME_MS = 30 * 24 * 60 * 60 * 1000;

export class CheckoutError extends Error {
  constructor(message, statusCode = 400, code = "CHECKOUT_ERROR") {
    super(message);
    this.name = "CheckoutError";
    this.statusCode = statusCode;
    this.code = code;
  }
}

const asId = (value) => (value == null ? "" : String(value));

const normalizeCouponCode = (code) =>
  typeof code === "string" ? code.trim().toUpperCase() : "";

const getPaymentIntentId = (paymentIntent) =>
  typeof paymentIntent === "string"
    ? paymentIntent
    : paymentIntent?.id || undefined;

const getClientUrl = () => {
  const clientUrl = process.env.CLIENT_URL?.replace(/\/$/, "");
  if (!clientUrl) {
    throw new CheckoutError(
      "CLIENT_URL is not configured",
      500,
      "CHECKOUT_CONFIGURATION_ERROR",
    );
  }
  return clientUrl;
};

const priceToCents = (price) => {
  const numericPrice = Number(price);
  const cents = Math.round(numericPrice * 100);
  if (
    !Number.isFinite(numericPrice) ||
    numericPrice < 0 ||
    !Number.isSafeInteger(cents)
  ) {
    throw new CheckoutError(
      "A product has an invalid server-side price",
      500,
      "INVALID_PRODUCT_PRICE",
    );
  }
  return cents;
};

const parseRequestedItems = (products) => {
  if (!Array.isArray(products) || products.length === 0) {
    throw new CheckoutError(
      "Products must be a non-empty array",
      400,
      "INVALID_CART",
    );
  }

  const quantitiesById = new Map();
  for (const item of products) {
    const productId = item?.productId ?? item?._id ?? item?.id;
    const quantity = Number(item?.quantity ?? 1);

    if (!mongoose.isValidObjectId(productId)) {
      throw new CheckoutError(
        "Every cart item must contain a valid product ID",
        400,
        "INVALID_PRODUCT_ID",
      );
    }
    if (
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      quantity > MAX_QUANTITY_PER_PRODUCT
    ) {
      throw new CheckoutError(
        `Product quantity must be an integer between 1 and ${MAX_QUANTITY_PER_PRODUCT}`,
        400,
        "INVALID_QUANTITY",
      );
    }

    const id = String(productId);
    const combinedQuantity = (quantitiesById.get(id) || 0) + quantity;
    if (combinedQuantity > MAX_QUANTITY_PER_PRODUCT) {
      throw new CheckoutError(
        `Combined product quantity cannot exceed ${MAX_QUANTITY_PER_PRODUCT}`,
        400,
        "INVALID_QUANTITY",
      );
    }
    quantitiesById.set(id, combinedQuantity);
  }

  if (quantitiesById.size > MAX_DISTINCT_PRODUCTS) {
    throw new CheckoutError(
      `A checkout can contain at most ${MAX_DISTINCT_PRODUCTS} distinct products`,
      400,
      "CART_TOO_LARGE",
    );
  }

  return quantitiesById;
};

const loadCanonicalItems = async (products) => {
  const quantitiesById = parseRequestedItems(products);
  const productIds = [...quantitiesById.keys()];
  const databaseProducts = await Product.find({
    _id: { $in: productIds },
  }).lean();

  if (databaseProducts.length !== productIds.length) {
    throw new CheckoutError(
      "One or more products no longer exist",
      400,
      "PRODUCT_NOT_FOUND",
    );
  }

  const productsById = new Map(
    databaseProducts.map((product) => [String(product._id), product]),
  );
  let subtotalAmountCents = 0;
  const items = productIds.map((productId) => {
    const product = productsById.get(productId);
    const quantity = quantitiesById.get(productId);
    const unitAmountCents = priceToCents(product.price);
    const lineAmount = unitAmountCents * quantity;

    if (!Number.isSafeInteger(lineAmount)) {
      throw new CheckoutError(
        "The cart total is too large",
        400,
        "CART_TOTAL_TOO_LARGE",
      );
    }
    subtotalAmountCents += lineAmount;

    return {
      product: product._id,
      name: product.name,
      image: product.image,
      category: product.category,
      unitAmountCents,
      quantity,
    };
  });

  if (
    !Number.isSafeInteger(subtotalAmountCents) ||
    subtotalAmountCents > MAX_ORDER_AMOUNT_CENTS
  ) {
    throw new CheckoutError(
      "The cart total is too large",
      400,
      "CART_TOTAL_TOO_LARGE",
    );
  }

  return { items, subtotalAmountCents };
};

const reserveCoupon = async ({ attempt, couponCode }) => {
  if (couponCode == null || couponCode === "") return null;
  const code = normalizeCouponCode(couponCode);
  if (!code || code.length > 64) {
    throw new CheckoutError("Coupon code is invalid", 400, "INVALID_COUPON");
  }

  const now = new Date();
  const coupon = await Coupon.findOneAndUpdate(
    {
      code,
      userId: attempt.user,
      isActive: true,
      expirationDate: { $gt: now },
      $or: [{ status: "active" }, { status: { $exists: false } }],
    },
    {
      $set: {
        isActive: false,
        status: "reserved",
        reservedByCheckout: attempt._id,
        reservationExpiresAt: attempt.expiresAt,
      },
    },
    { new: true },
  );

  if (!coupon) {
    throw new CheckoutError(
      "Coupon is invalid, expired, or already reserved",
      400,
      "INVALID_COUPON",
    );
  }

  const discountAmountCents = Math.min(
    attempt.subtotalAmountCents,
    Math.round((attempt.subtotalAmountCents * coupon.discountPercentage) / 100),
  );

  return {
    coupon: coupon._id,
    code: coupon.code,
    discountPercentage: coupon.discountPercentage,
    discountAmountCents,
  };
};

const findUsableGiftCard = (codeHash) =>
  GiftCard.findOne({
    codeHash,
    status: "active",
    currency: CURRENCY,
    $or: [
      { expiresAt: null },
      { expiresAt: { $exists: false } },
      { expiresAt: { $gt: new Date() } },
    ],
  });

const reserveGiftCard = async ({
  attempt,
  giftCardCode,
  amountAfterCouponCents,
}) => {
  if (giftCardCode == null || giftCardCode === "") return null;
  const normalizedCode = normalizeGiftCardCode(giftCardCode);
  if (!normalizedCode || normalizedCode.length > 128) {
    throw new CheckoutError(
      "Gift card code is invalid",
      400,
      "INVALID_GIFT_CARD",
    );
  }

  const codeHash = hashGiftCardCode(normalizedCode);
  for (let retry = 0; retry < 3; retry += 1) {
    const giftCard = await findUsableGiftCard(codeHash);
    if (!giftCard || giftCard.availableBalanceCents <= 0) {
      throw new CheckoutError(
        "Gift card is invalid, expired, or has no available balance",
        400,
        "INVALID_GIFT_CARD",
      );
    }

    let amountCents;
    if (giftCard.availableBalanceCents >= amountAfterCouponCents) {
      amountCents = amountAfterCouponCents;
    } else {
      const maximumWhileLeavingStripeMinimum = Math.max(
        0,
        amountAfterCouponCents - MIN_STRIPE_CHARGE_CENTS,
      );
      amountCents = Math.min(
        giftCard.availableBalanceCents,
        maximumWhileLeavingStripeMinimum,
      );
    }

    if (amountCents <= 0) {
      throw new CheckoutError(
        "This gift card must cover the full total when the remaining card charge would be under $0.50",
        400,
        "GIFT_CARD_REMAINDER_TOO_SMALL",
      );
    }

    const reserved = await GiftCard.findOneAndUpdate(
      {
        _id: giftCard._id,
        status: "active",
        currency: CURRENCY,
        availableBalanceCents: { $gte: amountCents },
        "reservations.checkoutAttempt": { $ne: attempt._id },
        $or: [
          { expiresAt: null },
          { expiresAt: { $exists: false } },
          { expiresAt: { $gt: new Date() } },
        ],
      },
      {
        $inc: {
          availableBalanceCents: -amountCents,
          reservedBalanceCents: amountCents,
        },
        $push: {
          reservations: {
            checkoutAttempt: attempt._id,
            amountCents,
            status: "reserved",
            reservedAt: new Date(),
          },
        },
      },
      { new: true },
    );

    if (reserved) {
      return {
        giftCard: reserved._id,
        codeLast4: reserved.codeLast4,
        amountCents,
      };
    }
  }

  throw new CheckoutError(
    "Gift card balance changed; please try again",
    409,
    "GIFT_CARD_BALANCE_CHANGED",
  );
};

const releaseCouponReservation = async (attempt) => {
  if (!attempt.coupon?.coupon) return;
  const now = new Date();

  await Coupon.findOneAndUpdate(
    {
      _id: attempt.coupon.coupon,
      status: "reserved",
      reservedByCheckout: attempt._id,
      expirationDate: { $gt: now },
    },
    {
      $set: { status: "active", isActive: true },
      $unset: {
        reservedByCheckout: 1,
        reservationExpiresAt: 1,
        reservedBySession: 1,
      },
    },
  );

  await Coupon.findOneAndUpdate(
    {
      _id: attempt.coupon.coupon,
      status: "reserved",
      reservedByCheckout: attempt._id,
      expirationDate: { $lte: now },
    },
    {
      $set: { status: "expired", isActive: false },
      $unset: {
        reservedByCheckout: 1,
        reservationExpiresAt: 1,
        reservedBySession: 1,
      },
    },
  );
};

const releaseGiftCardReservation = async (attempt) => {
  const giftCardId = attempt.giftCard?.giftCard;
  const amountCents = attempt.giftCard?.amountCents || 0;
  if (!giftCardId || amountCents <= 0) return;

  await GiftCard.findOneAndUpdate(
    {
      _id: giftCardId,
      reservedBalanceCents: { $gte: amountCents },
      reservations: {
        $elemMatch: {
          checkoutAttempt: attempt._id,
          status: "reserved",
          amountCents,
        },
      },
    },
    {
      $inc: {
        availableBalanceCents: amountCents,
        reservedBalanceCents: -amountCents,
      },
      $set: {
        "reservations.$.status": "released",
        "reservations.$.finalizedAt": new Date(),
      },
    },
  );
};

export const releaseCheckoutReservations = async (
  attemptOrId,
  status = "expired",
  reason = "Checkout expired",
) => {
  const attempt =
    typeof attemptOrId === "string" ||
    attemptOrId instanceof mongoose.Types.ObjectId
      ? await CheckoutAttempt.findById(attemptOrId)
      : attemptOrId;
  if (!attempt || attempt.status === "fulfilled") return attempt;

  await Promise.all([
    releaseCouponReservation(attempt),
    releaseGiftCardReservation(attempt),
  ]);
  return CheckoutAttempt.findOneAndUpdate(
    { _id: attempt._id, status: { $ne: "fulfilled" } },
    {
      $set: {
        status,
        failureReason: reason,
      },
    },
    { new: true },
  );
};

const commitCouponReservation = async (attempt, order) => {
  if (!attempt.coupon?.coupon) return;

  const redeemed = await Coupon.findOneAndUpdate(
    {
      _id: attempt.coupon.coupon,
      status: "reserved",
      reservedByCheckout: attempt._id,
    },
    {
      $set: {
        status: "redeemed",
        isActive: false,
        redeemedAt: new Date(),
        redeemedByOrder: order._id,
      },
      $unset: {
        reservedByCheckout: 1,
        reservationExpiresAt: 1,
        reservedBySession: 1,
      },
    },
    { new: true },
  );

  if (redeemed) return;
  const existing = await Coupon.findById(attempt.coupon.coupon).lean();
  if (
    existing?.status !== "redeemed" ||
    asId(existing.redeemedByOrder) !== asId(order._id)
  ) {
    throw new CheckoutError(
      "Coupon reservation could not be finalized",
      409,
      "COUPON_RESERVATION_MISMATCH",
    );
  }
};

const commitGiftCardReservation = async (attempt, order) => {
  const giftCardId = attempt.giftCard?.giftCard;
  const amountCents = attempt.giftCard?.amountCents || 0;
  if (!giftCardId || amountCents <= 0) return;

  const committed = await GiftCard.findOneAndUpdate(
    {
      _id: giftCardId,
      reservedBalanceCents: { $gte: amountCents },
      reservations: {
        $elemMatch: {
          checkoutAttempt: attempt._id,
          status: "reserved",
          amountCents,
        },
      },
    },
    {
      $inc: {
        reservedBalanceCents: -amountCents,
        redeemedBalanceCents: amountCents,
      },
      $set: {
        "reservations.$.status": "redeemed",
        "reservations.$.finalizedAt": new Date(),
        "reservations.$.order": order._id,
      },
    },
    { new: true },
  );

  if (committed) return;
  const existing = await GiftCard.findById(giftCardId).lean();
  const reservation = existing?.reservations?.find(
    (entry) =>
      asId(entry.checkoutAttempt) === asId(attempt._id) &&
      entry.amountCents === amountCents,
  );
  if (
    reservation?.status !== "redeemed" ||
    asId(reservation.order) !== asId(order._id)
  ) {
    throw new CheckoutError(
      "Gift card reservation could not be finalized",
      409,
      "GIFT_CARD_RESERVATION_MISMATCH",
    );
  }
};

const generateRewardCode = () =>
  `NEXT10-${crypto.randomBytes(16).toString("base64url").toUpperCase()}`;

const issueNextPurchaseReward = async (attempt, order, hasPaidTender) => {
  if (!attempt.rewardEligible || !hasPaidTender) return null;

  const existing = await Coupon.findOne({ issuedFromOrder: order._id });
  if (existing) return existing;

  for (let retry = 0; retry < 5; retry += 1) {
    try {
      return await Coupon.create({
        code: generateRewardCode(),
        discountPercentage: REWARD_PERCENTAGE,
        expirationDate: new Date(Date.now() + REWARD_LIFETIME_MS),
        isActive: true,
        status: "active",
        userId: attempt.user,
        source: "reward",
        issuedFromOrder: order._id,
      });
    } catch (error) {
      if (error?.code !== 11000) throw error;
      const concurrentlyIssued = await Coupon.findOne({
        issuedFromOrder: order._id,
      });
      if (concurrentlyIssued) return concurrentlyIssued;
    }
  }

  throw new CheckoutError(
    "Unable to issue the next-purchase reward",
    500,
    "REWARD_ISSUE_FAILED",
  );
};

const createOrLoadOrder = async (attempt, stripeSession) => {
  const couponDiscountCents = attempt.coupon?.discountAmountCents || 0;
  const giftCardAmountCents = attempt.giftCard?.amountCents || 0;
  const saleTotalCents = attempt.subtotalAmountCents - couponDiscountCents;
  const paymentIntentId =
    getPaymentIntentId(stripeSession?.payment_intent) ||
    attempt.stripePaymentIntentId;

  const payload = {
    user: attempt.user,
    products: attempt.items.map((item) => ({
      product: item.product,
      quantity: item.quantity,
      price: item.unitAmountCents / 100,
      name: item.name,
      image: item.image,
      category: item.category,
    })),
    subtotalAmount: attempt.subtotalAmountCents / 100,
    discountAmount: couponDiscountCents / 100,
    giftCardAmount: giftCardAmountCents / 100,
    stripeAmount: attempt.amountDueCents / 100,
    totalAmount: saleTotalCents / 100,
    checkoutAttempt: attempt._id,
    stripePaymentIntentId: paymentIntentId,
    currency: attempt.currency,
    status: "paid",
    coupon: attempt.coupon?.coupon,
    giftCard: attempt.giftCard?.giftCard,
    paidAt: attempt.paidAt || new Date(),
    fulfilledAt: new Date(),
  };
  if (attempt.stripeSessionId)
    payload.stripeSessionId = attempt.stripeSessionId;

  try {
    return await Order.create(payload);
  } catch (error) {
    if (error?.code !== 11000) throw error;
    const existing = await Order.findOne({ checkoutAttempt: attempt._id });
    if (!existing) throw error;
    return existing;
  }
};

const fulfillAttempt = async (
  attemptOrId,
  { stripeSession = null, hasPaidTender = false } = {},
) => {
  let attempt =
    typeof attemptOrId === "string" ||
    attemptOrId instanceof mongoose.Types.ObjectId
      ? await CheckoutAttempt.findById(attemptOrId)
      : attemptOrId;
  if (!attempt)
    throw new CheckoutError(
      "Checkout attempt not found",
      404,
      "CHECKOUT_NOT_FOUND",
    );

  if (attempt.status === "fulfilled" && attempt.order) {
    const [order, reward] = await Promise.all([
      Order.findById(attempt.order),
      Coupon.findOne({ issuedFromOrder: attempt.order }),
    ]);
    return { attempt, order, reward };
  }

  const paymentIntentId = getPaymentIntentId(stripeSession?.payment_intent);
  attempt = await CheckoutAttempt.findByIdAndUpdate(
    attempt._id,
    {
      $set: {
        status: "paid",
        paidAt: attempt.paidAt || new Date(),
        stripePaymentStatus:
          stripeSession?.payment_status ||
          attempt.stripePaymentStatus ||
          "paid",
        ...(paymentIntentId ? { stripePaymentIntentId: paymentIntentId } : {}),
      },
    },
    { new: true },
  );

  const order = await createOrLoadOrder(attempt, stripeSession);
  await commitCouponReservation(attempt, order);
  await commitGiftCardReservation(attempt, order);
  const reward = await issueNextPurchaseReward(attempt, order, hasPaidTender);
  await User.updateOne(
    { _id: attempt.user },
    {
      $pull: {
        cartItems: {
          product: { $in: attempt.items.map((item) => item.product) },
        },
      },
    },
  );

  attempt = await CheckoutAttempt.findByIdAndUpdate(
    attempt._id,
    {
      $set: {
        status: "fulfilled",
        order: order._id,
        fulfilledAt: new Date(),
        failureReason: null,
      },
    },
    { new: true },
  );

  return { attempt, order, reward };
};

const publicCheckoutResult = ({ attempt, order = null, reward = null }) => ({
  checkoutAttemptId: attempt._id,
  status: attempt.status,
  requiresPayment: attempt.status === "awaiting_payment",
  id: attempt.stripeSessionId || null,
  url: attempt.stripeCheckoutUrl || null,
  totalAmount: attempt.amountDueCents / 100,
  orderId: order?._id || attempt.order || null,
  reward: reward
    ? {
        code: reward.code,
        discountPercentage: reward.discountPercentage,
        expirationDate: reward.expirationDate,
      }
    : null,
});

const resumeExistingAttempt = async (attempt) => {
  if (attempt.status === "fulfilled") {
    const [order, reward] = await Promise.all([
      Order.findById(attempt.order),
      Coupon.findOne({ issuedFromOrder: attempt.order }),
    ]);
    return publicCheckoutResult({ attempt, order, reward });
  }
  if (attempt.status === "awaiting_payment" && attempt.stripeSessionId) {
    return publicCheckoutResult({ attempt });
  }
  if (attempt.status === "paid" && attempt.amountDueCents === 0) {
    const fulfilled = await fulfillAttempt(attempt, {
      hasPaidTender: (attempt.giftCard?.amountCents || 0) > 0,
    });
    return publicCheckoutResult(fulfilled);
  }
  if (attempt.status === "creating") {
    throw new CheckoutError(
      "This checkout request is already being processed",
      409,
      "CHECKOUT_IN_PROGRESS",
    );
  }
  throw new CheckoutError(
    `This checkout request is ${attempt.status}`,
    409,
    "CHECKOUT_NOT_REUSABLE",
  );
};

export const createCheckout = async ({
  userId,
  products,
  couponCode,
  giftCardCode,
  requestKey,
}) => {
  const normalizedRequestKey =
    typeof requestKey === "string" ? requestKey.trim() : "";
  if (normalizedRequestKey.length > 200) {
    throw new CheckoutError(
      "Idempotency-Key must be 200 characters or fewer",
      400,
      "INVALID_IDEMPOTENCY_KEY",
    );
  }

  if (normalizedRequestKey) {
    const existing = await CheckoutAttempt.findOne({
      user: userId,
      requestKey: normalizedRequestKey,
    });
    if (existing) return resumeExistingAttempt(existing);
  }

  const { items, subtotalAmountCents } = await loadCanonicalItems(products);
  const expiresAt = new Date(Date.now() + CHECKOUT_TTL_SECONDS * 1000);
  let attempt;
  try {
    attempt = await CheckoutAttempt.create({
      user: userId,
      ...(normalizedRequestKey ? { requestKey: normalizedRequestKey } : {}),
      items,
      currency: CURRENCY,
      subtotalAmountCents,
      amountDueCents: subtotalAmountCents,
      rewardEligible: subtotalAmountCents > REWARD_THRESHOLD_CENTS,
      status: "creating",
      expiresAt,
    });
  } catch (error) {
    if (error?.code !== 11000 || !normalizedRequestKey) throw error;
    const existing = await CheckoutAttempt.findOne({
      user: userId,
      requestKey: normalizedRequestKey,
    });
    if (!existing) throw error;
    return resumeExistingAttempt(existing);
  }

  let stripeSession = null;
  try {
    const coupon = await reserveCoupon({ attempt, couponCode });
    const couponDiscountCents = coupon?.discountAmountCents || 0;
    const amountAfterCouponCents = subtotalAmountCents - couponDiscountCents;
    if (coupon) {
      attempt.coupon = coupon;
      await attempt.save();
    }

    const giftCard = await reserveGiftCard({
      attempt,
      giftCardCode,
      amountAfterCouponCents,
    });
    const giftCardAmountCents = giftCard?.amountCents || 0;
    attempt.giftCard = giftCard || undefined;
    attempt.amountDueCents = amountAfterCouponCents - giftCardAmountCents;
    await attempt.save();

    if (attempt.amountDueCents === 0) {
      const internalSessionId = `internal_${attempt._id}`;
      attempt.status = "paid";
      attempt.stripePaymentStatus = "no_payment_required";
      attempt.stripeCheckoutUrl = `${getClientUrl()}/purchase-success?session_id=${encodeURIComponent(internalSessionId)}`;
      attempt.paidAt = new Date();
      await attempt.save();
      const fulfilled = await fulfillAttempt(attempt, {
        hasPaidTender: giftCardAmountCents > 0,
      });
      return publicCheckoutResult(fulfilled);
    }

    const totalPromotionCents = couponDiscountCents + giftCardAmountCents;
    let stripeDiscountCouponId;
    if (totalPromotionCents > 0) {
      const stripeCoupon = await stripe.coupons.create(
        {
          amount_off: totalPromotionCents,
          currency: CURRENCY,
          duration: "once",
          max_redemptions: 1,
          name: `DashDoor checkout ${String(attempt._id).slice(-20)}`,
        },
        { idempotencyKey: `checkout:${attempt._id}:discount` },
      );
      stripeDiscountCouponId = stripeCoupon.id;
      attempt.stripeDiscountCouponId = stripeCoupon.id;
      await attempt.save();
    }

    const clientUrl = getClientUrl();

    const lineItems = attempt.items
      .filter((item) => item.unitAmountCents > 0)
      .map((item) => ({
        price_data: {
          currency: CURRENCY,
          product_data: {
            name: item.name.slice(0, 127),
            ...(item.image && /^https:\/\//i.test(item.image)
              ? { images: [item.image] }
              : {}),
          },
          unit_amount: item.unitAmountCents,
        },
        quantity: item.quantity,
      }));

    stripeSession = await stripe.checkout.sessions.create(
      {
        payment_method_types: ["card"],
        line_items: lineItems,
        mode: "payment",
        success_url: `${clientUrl}/purchase-success?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${clientUrl}/purchase-cancel?checkout_attempt_id=${attempt._id}`,
        expires_at: Math.floor(expiresAt.getTime() / 1000),
        client_reference_id: String(userId),
        ...(stripeDiscountCouponId
          ? { discounts: [{ coupon: stripeDiscountCouponId }] }
          : {}),
        metadata: {
          checkoutAttemptId: String(attempt._id),
          userId: String(userId),
        },
      },
      { idempotencyKey: `checkout:${attempt._id}:session` },
    );

    if (
      stripeSession.amount_total !== attempt.amountDueCents ||
      stripeSession.currency !== CURRENCY
    ) {
      throw new CheckoutError(
        "Stripe total did not match the server total",
        500,
        "STRIPE_TOTAL_MISMATCH",
      );
    }

    attempt.stripeSessionId = stripeSession.id;
    attempt.stripeCheckoutUrl = stripeSession.url;
    attempt.status = "awaiting_payment";
    await attempt.save();

    return publicCheckoutResult({ attempt });
  } catch (error) {
    const currentAttempt = await CheckoutAttempt.findById(attempt._id).catch(
      () => null,
    );
    if (
      currentAttempt &&
      !["paid", "fulfilled"].includes(currentAttempt.status)
    ) {
      if (stripeSession?.status === "open") {
        await stripe.checkout.sessions
          .expire(stripeSession.id)
          .catch(() => null);
      }
      await releaseCheckoutReservations(
        attempt,
        "failed",
        error instanceof CheckoutError
          ? error.message
          : "Checkout creation failed",
      ).catch(() => null);
    }
    throw error;
  }
};

const validateStripeSessionForAttempt = (session, attempt, expectedUserId) => {
  if (!session || session.mode !== "payment") {
    throw new CheckoutError(
      "Stripe session is not a payment session",
      400,
      "INVALID_STRIPE_SESSION",
    );
  }
  if (asId(session.metadata?.checkoutAttemptId) !== asId(attempt._id)) {
    throw new CheckoutError(
      "Stripe session does not match this checkout",
      409,
      "STRIPE_SESSION_MISMATCH",
    );
  }
  if (asId(session.metadata?.userId) !== asId(attempt.user)) {
    throw new CheckoutError(
      "Stripe session user does not match this checkout",
      403,
      "STRIPE_USER_MISMATCH",
    );
  }
  if (expectedUserId && asId(expectedUserId) !== asId(attempt.user)) {
    throw new CheckoutError(
      "This checkout belongs to another user",
      403,
      "CHECKOUT_OWNERSHIP_MISMATCH",
    );
  }
  if (attempt.stripeSessionId && session.id !== attempt.stripeSessionId) {
    throw new CheckoutError(
      "Stripe session ID does not match this checkout",
      409,
      "STRIPE_SESSION_MISMATCH",
    );
  }
  if (
    session.amount_total !== attempt.amountDueCents ||
    session.currency !== attempt.currency
  ) {
    throw new CheckoutError(
      "Paid amount does not match the server checkout",
      409,
      "PAID_AMOUNT_MISMATCH",
    );
  }
};

export const fulfillStripeCheckoutSession = async (
  session,
  { expectedUserId } = {},
) => {
  const attemptId = session?.metadata?.checkoutAttemptId;
  if (!mongoose.isValidObjectId(attemptId)) {
    throw new CheckoutError(
      "Stripe session has no valid checkout reference",
      400,
      "INVALID_STRIPE_SESSION",
    );
  }

  const attempt = await CheckoutAttempt.findById(attemptId);
  if (!attempt)
    throw new CheckoutError(
      "Checkout attempt not found",
      404,
      "CHECKOUT_NOT_FOUND",
    );
  validateStripeSessionForAttempt(session, attempt, expectedUserId);

  if (session.payment_status !== "paid") {
    throw new CheckoutError(
      `Payment is not complete (status: ${session.payment_status || "unknown"})`,
      409,
      "PAYMENT_NOT_PAID",
    );
  }

  return fulfillAttempt(attempt, {
    stripeSession: session,
    hasPaidTender: true,
  });
};

export const fulfillInternalCheckout = async (
  internalSessionId,
  { expectedUserId } = {},
) => {
  const attemptId =
    typeof internalSessionId === "string"
      ? internalSessionId.replace(/^internal_/, "")
      : "";
  if (
    typeof internalSessionId !== "string" ||
    !internalSessionId.startsWith("internal_") ||
    !mongoose.isValidObjectId(attemptId)
  ) {
    throw new CheckoutError(
      "Internal checkout reference is invalid",
      400,
      "INVALID_CHECKOUT_REFERENCE",
    );
  }

  const attempt = await CheckoutAttempt.findById(attemptId);
  if (!attempt)
    throw new CheckoutError(
      "Checkout attempt not found",
      404,
      "CHECKOUT_NOT_FOUND",
    );
  if (expectedUserId && asId(expectedUserId) !== asId(attempt.user)) {
    throw new CheckoutError(
      "This checkout belongs to another user",
      403,
      "CHECKOUT_OWNERSHIP_MISMATCH",
    );
  }
  if (
    attempt.amountDueCents !== 0 ||
    !["paid", "fulfilled"].includes(attempt.status)
  ) {
    throw new CheckoutError(
      "This checkout has not been completed",
      409,
      "CHECKOUT_NOT_COMPLETE",
    );
  }

  return fulfillAttempt(attempt, {
    hasPaidTender: (attempt.giftCard?.amountCents || 0) > 0,
  });
};

export const expireStripeCheckoutSession = async (
  session,
  { expectedUserId, status = "expired" } = {},
) => {
  const attemptId = session?.metadata?.checkoutAttemptId;
  if (!mongoose.isValidObjectId(attemptId)) {
    throw new CheckoutError(
      "Stripe session has no valid checkout reference",
      400,
      "INVALID_STRIPE_SESSION",
    );
  }

  const attempt = await CheckoutAttempt.findById(attemptId);
  if (!attempt)
    throw new CheckoutError(
      "Checkout attempt not found",
      404,
      "CHECKOUT_NOT_FOUND",
    );
  validateStripeSessionForAttempt(session, attempt, expectedUserId);
  if (attempt.status === "fulfilled") return attempt;

  return releaseCheckoutReservations(
    attempt,
    status,
    status === "canceled"
      ? "Checkout canceled"
      : "Stripe Checkout session expired",
  );
};

export const cancelCheckoutForUser = async ({
  userId,
  sessionId,
  checkoutAttemptId,
}) => {
  let resolvedSessionId = typeof sessionId === "string" ? sessionId.trim() : "";
  if (!resolvedSessionId) {
    if (!mongoose.isValidObjectId(checkoutAttemptId)) {
      throw new CheckoutError(
        "A valid sessionId or checkoutAttemptId is required",
        400,
        "INVALID_CHECKOUT_REFERENCE",
      );
    }
    const attempt = await CheckoutAttempt.findById(checkoutAttemptId);
    if (!attempt)
      throw new CheckoutError(
        "Checkout attempt not found",
        404,
        "CHECKOUT_NOT_FOUND",
      );
    if (asId(attempt.user) !== asId(userId)) {
      throw new CheckoutError(
        "This checkout belongs to another user",
        403,
        "CHECKOUT_OWNERSHIP_MISMATCH",
      );
    }
    if (attempt.status === "fulfilled") {
      throw new CheckoutError(
        "This checkout has already been completed",
        409,
        "CHECKOUT_ALREADY_COMPLETE",
      );
    }
    resolvedSessionId = attempt.stripeSessionId || "";
  }

  if (!resolvedSessionId || resolvedSessionId.startsWith("internal_")) {
    throw new CheckoutError(
      "This checkout cannot be canceled",
      409,
      "CHECKOUT_NOT_CANCELABLE",
    );
  }

  let session = await stripe.checkout.sessions.retrieve(resolvedSessionId);
  if (session.payment_status === "paid") {
    await fulfillStripeCheckoutSession(session, { expectedUserId: userId });
    throw new CheckoutError(
      "Payment is already complete and cannot be canceled",
      409,
      "CHECKOUT_ALREADY_PAID",
    );
  }
  if (session.status === "open") {
    session = await stripe.checkout.sessions.expire(resolvedSessionId);
  }

  const attempt = await expireStripeCheckoutSession(session, {
    expectedUserId: userId,
    status: "canceled",
  });
  return publicCheckoutResult({ attempt });
};

export const getCheckoutResult = publicCheckoutResult;
