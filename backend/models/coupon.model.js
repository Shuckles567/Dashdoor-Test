import mongoose from "mongoose";

const couponSchema = new mongoose.Schema(
	{
			code: {
				type: String,
				required: true,
				unique: true,
				trim: true,
				uppercase: true,
				minlength: 4,
				maxlength: 64,
			},
		discountPercentage: {
			type: Number,
			required: true,
				min: 1,
				max: 100,
				validate: {
					validator: Number.isInteger,
					message: "Discount percentage must be an integer",
				},
		},
		expirationDate: {
			type: Date,
			required: true,
		},
			isActive: {
				type: Boolean,
				default: true,
			},
			status: {
				type: String,
				enum: ["active", "reserved", "redeemed", "expired", "revoked"],
				default: "active",
				index: true,
			},
			userId: {
			type: mongoose.Schema.Types.ObjectId,
			ref: "User",
			required: true,
			},
			source: {
				type: String,
				enum: ["reward", "admin"],
				default: "reward",
			},
			issuedFromOrder: {
				type: mongoose.Schema.Types.ObjectId,
				ref: "Order",
			},
			redeemedByOrder: {
				type: mongoose.Schema.Types.ObjectId,
				ref: "Order",
			},
			redeemedAt: Date,
			stripeCouponId: String,
			reservedBySession: String,
			reservedByCheckout: {
				type: mongoose.Schema.Types.ObjectId,
				ref: "CheckoutAttempt",
			},
			reservationExpiresAt: Date,
	},
	{
		timestamps: true,
	}
);

couponSchema.index({ userId: 1, isActive: 1, expirationDate: -1 });
couponSchema.index({ issuedFromOrder: 1 }, { unique: true, sparse: true });
couponSchema.index({ reservedByCheckout: 1 }, { sparse: true });

const Coupon = mongoose.model("Coupon", couponSchema);

export default Coupon;
