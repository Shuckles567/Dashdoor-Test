import { AppError, normalizeCode } from "../lib/http.js";
import Coupon from "../models/coupon.model.js";

const activeStatusFilter = { $or: [{ status: "active" }, { status: { $exists: false } }] };

export const getCoupon = async (req, res, next) => {
	try {
		const now = new Date();
		await Coupon.updateMany(
			{ userId: req.user._id, isActive: true, expirationDate: { $lte: now } },
			{ $set: { isActive: false, status: "expired" } }
		);
		const coupon = await Coupon.findOne({
			userId: req.user._id,
			isActive: true,
			expirationDate: { $gt: now },
			...activeStatusFilter,
		})
			.sort({ createdAt: -1 })
			.lean();
		res.json(coupon || null);
	} catch (error) {
		next(error);
	}
};

export const validateCoupon = async (req, res, next) => {
	try {
		const code = normalizeCode(req.body?.code, "coupon code");
		const now = new Date();
		const coupon = await Coupon.findOne({
			code,
			userId: req.user._id,
			isActive: true,
			expirationDate: { $gt: now },
			...activeStatusFilter,
		});
		if (!coupon) {
			await Coupon.updateOne(
				{ code, userId: req.user._id, isActive: true, expirationDate: { $lte: now } },
				{ $set: { isActive: false, status: "expired" } }
			);
			throw new AppError(404, "Coupon is invalid, expired, or unavailable");
		}

		res.json({
			message: "Coupon is valid",
			code: coupon.code,
			discountPercentage: coupon.discountPercentage,
			expirationDate: coupon.expirationDate,
		});
	} catch (error) {
		next(error);
	}
};
