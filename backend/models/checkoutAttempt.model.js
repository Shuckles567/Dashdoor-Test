import mongoose from "mongoose";

const checkoutItemSchema = new mongoose.Schema(
	{
		product: {
			type: mongoose.Schema.Types.ObjectId,
			ref: "Product",
			required: true,
		},
		name: { type: String, required: true },
		image: String,
		category: String,
		unitAmountCents: {
			type: Number,
			required: true,
			min: 0,
			validate: Number.isInteger,
		},
		quantity: {
			type: Number,
			required: true,
			min: 1,
			validate: Number.isInteger,
		},
	},
	{ _id: false }
);

const checkoutAttemptSchema = new mongoose.Schema(
	{
		user: {
			type: mongoose.Schema.Types.ObjectId,
			ref: "User",
			required: true,
			index: true,
		},
		requestKey: {
			type: String,
			trim: true,
			maxlength: 200,
		},
		items: {
			type: [checkoutItemSchema],
			validate: {
				validator: (items) => Array.isArray(items) && items.length > 0,
				message: "A checkout attempt must contain at least one item",
			},
		},
		currency: {
			type: String,
			required: true,
			default: "usd",
			lowercase: true,
		},
		subtotalAmountCents: {
			type: Number,
			required: true,
			min: 0,
			validate: Number.isInteger,
		},
		coupon: {
			coupon: { type: mongoose.Schema.Types.ObjectId, ref: "Coupon" },
			code: String,
			discountPercentage: { type: Number, min: 0, max: 100 },
			discountAmountCents: { type: Number, min: 0, default: 0 },
		},
		giftCard: {
			giftCard: { type: mongoose.Schema.Types.ObjectId, ref: "GiftCard" },
			codeLast4: String,
			amountCents: { type: Number, min: 0, default: 0 },
		},
		amountDueCents: {
			type: Number,
			required: true,
			min: 0,
			validate: Number.isInteger,
		},
		rewardEligible: {
			type: Boolean,
			required: true,
			default: false,
		},
		status: {
			type: String,
			enum: ["creating", "awaiting_payment", "paid", "fulfilled", "expired", "canceled", "failed"],
			default: "creating",
			index: true,
		},
		stripeSessionId: String,
		stripeCheckoutUrl: String,
		stripePaymentIntentId: String,
		stripeDiscountCouponId: String,
		stripePaymentStatus: String,
		order: {
			type: mongoose.Schema.Types.ObjectId,
			ref: "Order",
		},
		expiresAt: {
			type: Date,
			required: true,
			index: true,
		},
		failureReason: String,
		paidAt: Date,
		fulfilledAt: Date,
	},
	{ timestamps: true }
);

checkoutAttemptSchema.index(
	{ user: 1, requestKey: 1 },
	{
		unique: true,
		partialFilterExpression: { requestKey: { $type: "string" } },
	}
);
checkoutAttemptSchema.index({ stripeSessionId: 1 }, { unique: true, sparse: true });

const CheckoutAttempt = mongoose.model("CheckoutAttempt", checkoutAttemptSchema);

export default CheckoutAttempt;
