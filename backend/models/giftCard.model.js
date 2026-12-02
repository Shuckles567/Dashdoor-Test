import crypto from "crypto";
import mongoose from "mongoose";

export const normalizeGiftCardCode = (code) => (typeof code === "string" ? code.trim().toUpperCase() : "");

export const hashGiftCardCode = (code) =>
	crypto.createHash("sha256").update(normalizeGiftCardCode(code), "utf8").digest("hex");

const reservationSchema = new mongoose.Schema(
	{
		checkoutAttempt: {
			type: mongoose.Schema.Types.ObjectId,
			ref: "CheckoutAttempt",
			required: true,
		},
		amountCents: {
			type: Number,
			required: true,
			min: 1,
			validate: Number.isInteger,
		},
		status: {
			type: String,
			enum: ["reserved", "redeemed", "released"],
			default: "reserved",
		},
		reservedAt: { type: Date, default: Date.now },
		finalizedAt: Date,
		order: { type: mongoose.Schema.Types.ObjectId, ref: "Order" },
	},
	{ _id: false }
);

const giftCardSchema = new mongoose.Schema(
	{
		codeHash: {
			type: String,
			required: true,
			unique: true,
			select: false,
		},
		codeLast4: {
			type: String,
			required: true,
		},
		currency: {
			type: String,
			required: true,
			default: "usd",
			lowercase: true,
		},
		initialBalanceCents: {
			type: Number,
			required: true,
			min: 1,
			validate: Number.isInteger,
		},
		availableBalanceCents: {
			type: Number,
			required: true,
			min: 0,
			validate: Number.isInteger,
		},
		reservedBalanceCents: {
			type: Number,
			default: 0,
			min: 0,
			validate: Number.isInteger,
		},
		redeemedBalanceCents: {
			type: Number,
			default: 0,
			min: 0,
			validate: Number.isInteger,
		},
		status: {
			type: String,
			enum: ["active", "disabled"],
			default: "active",
			index: true,
		},
		expiresAt: Date,
		createdBy: {
			type: mongoose.Schema.Types.ObjectId,
			ref: "User",
			required: true,
		},
		recipientName: {
			type: String,
			trim: true,
			maxlength: 120,
		},
		recipientEmail: {
			type: String,
			trim: true,
			lowercase: true,
			maxlength: 254,
		},
		message: {
			type: String,
			trim: true,
			maxlength: 500,
		},
		reservations: {
			type: [reservationSchema],
			default: [],
		},
	},
	{ timestamps: true }
);

giftCardSchema.index({ status: 1, expiresAt: 1 });

const GiftCard = mongoose.model("GiftCard", giftCardSchema);

export default GiftCard;
