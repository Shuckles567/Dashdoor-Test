import mongoose from "mongoose";

import { AppError, requiredString } from "../lib/http.js";
import { stripe } from "../lib/stripe.js";
import {
	CheckoutError,
	cancelCheckoutForUser,
	createCheckout,
	expireStripeCheckoutSession,
	fulfillInternalCheckout,
	fulfillStripeCheckoutSession,
} from "../services/checkout.service.js";

const orderNumber = (order) => order?._id ? `DD-${String(order._id).slice(-8).toUpperCase()}` : null;

const confirmationPayload = ({ attempt, order, reward }) => ({
	success: attempt?.status === "fulfilled",
	status: attempt?.status || "unknown",
	paymentStatus: attempt?.status === "fulfilled" ? "paid" : attempt?.stripePaymentStatus || "pending",
	orderId: order?._id || attempt?.order || null,
	orderNumber: orderNumber(order) || (attempt?.order ? `DD-${String(attempt.order).slice(-8).toUpperCase()}` : null),
	rewardCoupon: reward
		? {
				code: reward.code,
				discountPercentage: reward.discountPercentage,
				expirationDate: reward.expirationDate,
		  }
		: null,
});

const forwardCheckoutError = (error, next) => {
	if (error instanceof CheckoutError) {
		return next(new AppError(error.statusCode, error.message, { code: error.code }));
	}
	return next(error);
};

export const createCheckoutSession = async (req, res, next) => {
	try {
		const result = await createCheckout({
			userId: req.user._id,
			products: req.body?.products,
			couponCode: req.body?.couponCode,
			giftCardCode: req.body?.giftCardCode,
			requestKey: req.get("idempotency-key"),
		});
		res.status(200).json(result);
	} catch (error) {
		forwardCheckoutError(error, next);
	}
};

export const checkoutSuccess = async (req, res, next) => {
	try {
		const sessionId = requiredString(req.body?.sessionId, "sessionId", { max: 255 });
		const result = sessionId.startsWith("internal_")
			? await fulfillInternalCheckout(sessionId, { expectedUserId: req.user._id })
			: await fulfillStripeCheckoutSession(
					await stripe.checkout.sessions.retrieve(sessionId),
					{ expectedUserId: req.user._id }
			  );
		res.json(confirmationPayload(result));
	} catch (error) {
		forwardCheckoutError(error, next);
	}
};

export const cancelCheckout = async (req, res, next) => {
	try {
		const checkoutAttemptId = req.body?.checkoutAttemptId;
		if (checkoutAttemptId && !mongoose.isValidObjectId(checkoutAttemptId)) {
			throw new AppError(400, "checkoutAttemptId is invalid");
		}
		const result = await cancelCheckoutForUser({
			userId: req.user._id,
			sessionId: req.body?.sessionId,
			checkoutAttemptId,
		});
		res.json(result);
	} catch (error) {
		forwardCheckoutError(error, next);
	}
};

export const stripeWebhook = async (req, res) => {
	const signature = req.get("stripe-signature");
	if (!signature || !process.env.STRIPE_WEBHOOK_SECRET) {
		return res.status(400).json({ message: "Stripe webhook is not configured" });
	}

	let event;
	try {
		event = stripe.webhooks.constructEvent(req.body, signature, process.env.STRIPE_WEBHOOK_SECRET);
	} catch (error) {
		return res.status(400).json({ message: `Invalid Stripe webhook: ${error.message}` });
	}

	try {
		if (["checkout.session.completed", "checkout.session.async_payment_succeeded"].includes(event.type)) {
			const session = event.data.object;
			if (session.payment_status === "paid") await fulfillStripeCheckoutSession(session);
		}

		if (["checkout.session.expired", "checkout.session.async_payment_failed"].includes(event.type)) {
			await expireStripeCheckoutSession(event.data.object, { status: "expired" });
		}

		return res.json({ received: true });
	} catch (error) {
		console.error(`Stripe webhook ${event.id} failed:`, error);
		return res.status(500).json({ message: "Stripe webhook processing failed" });
	}
};
