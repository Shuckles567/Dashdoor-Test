import mongoose from "mongoose";

const orderSchema = new mongoose.Schema(
	{
		user: {
			type: mongoose.Schema.Types.ObjectId,
			ref: "User",
			required: true,
		},
			products: [
				{
					_id: false,
					product: {
					type: mongoose.Schema.Types.ObjectId,
					ref: "Product",
					required: true,
				},
				quantity: {
					type: Number,
					required: true,
					min: 1,
				},
					price: {
					type: Number,
					required: true,
					min: 0,
					},
					name: String,
					image: String,
					category: String,
				},
			],
			subtotalAmount: {
				type: Number,
				min: 0,
			},
			discountAmount: {
				type: Number,
				min: 0,
				default: 0,
			},
			giftCardAmount: {
				type: Number,
				min: 0,
				default: 0,
			},
			stripeAmount: {
				type: Number,
				min: 0,
				default: 0,
			},
		totalAmount: {
			type: Number,
			required: true,
			min: 0,
		},
			stripeSessionId: {
				type: String,
			},
			checkoutAttempt: {
				type: mongoose.Schema.Types.ObjectId,
				ref: "CheckoutAttempt",
				required: true,
			},
			stripePaymentIntentId: String,
			currency: {
				type: String,
				default: "usd",
				lowercase: true,
			},
			status: {
				type: String,
				enum: ["paid", "refunded", "partially_refunded", "canceled"],
				default: "paid",
				index: true,
			},
			coupon: {
				type: mongoose.Schema.Types.ObjectId,
				ref: "Coupon",
			},
			giftCard: {
				type: mongoose.Schema.Types.ObjectId,
				ref: "GiftCard",
			},
			paidAt: {
				type: Date,
				default: Date.now,
			},
			fulfilledAt: Date,
		},
	{ timestamps: true }
);

orderSchema.index({ user: 1, createdAt: -1 });
orderSchema.index({ status: 1, paidAt: -1 });
orderSchema.index({ stripeSessionId: 1 }, { unique: true, sparse: true });
orderSchema.index({ checkoutAttempt: 1 }, { unique: true, sparse: true });

const Order = mongoose.model("Order", orderSchema);

export default Order;
