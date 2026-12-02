import crypto from "crypto";
import mongoose from "mongoose";

import GiftCard, { hashGiftCardCode, normalizeGiftCardCode } from "../models/giftCard.model.js";

const MAX_GIFT_CARD_CENTS = 1_000_000;

const createCode = () => `DDGC-${crypto.randomBytes(24).toString("base64url").toUpperCase()}`;

const amountToCents = ({ amount, amountCents }) => {
	if (amountCents != null) {
		const cents = Number(amountCents);
		return Number.isInteger(cents) ? cents : NaN;
	}

	const numericAmount = Number(amount);
	const cents = Math.round(numericAmount * 100);
	if (!Number.isFinite(numericAmount) || Math.abs(numericAmount * 100 - cents) > 1e-7) return NaN;
	return cents;
};

const giftCardView = (giftCard) => ({
	id: giftCard._id,
	last4: giftCard.codeLast4,
	currency: giftCard.currency,
	amount: giftCard.initialBalanceCents / 100,
	balance: giftCard.availableBalanceCents / 100,
	initialBalance: giftCard.initialBalanceCents / 100,
	availableBalance: giftCard.availableBalanceCents / 100,
	remainingBalance: giftCard.availableBalanceCents / 100,
	reservedBalance: giftCard.reservedBalanceCents / 100,
	redeemedBalance: giftCard.redeemedBalanceCents / 100,
	status: giftCard.status,
	expiresAt: giftCard.expiresAt || null,
	recipientName: giftCard.recipientName || "",
	recipientEmail: giftCard.recipientEmail || "",
	message: giftCard.message || "",
	createdAt: giftCard.createdAt,
});

export const issueGiftCard = async (req, res) => {
	try {
		const cents = amountToCents(req.body || {});
		if (!Number.isInteger(cents) || cents < 1 || cents > MAX_GIFT_CARD_CENTS) {
			return res.status(400).json({
				message: `Gift card value must be between $0.01 and $${MAX_GIFT_CARD_CENTS / 100}`,
			});
		}

		const currency = String(req.body?.currency || "usd").trim().toLowerCase();
		if (currency !== "usd") {
			return res.status(400).json({ message: "Only USD gift cards are currently supported" });
		}

		const recipientName = typeof req.body?.recipientName === "string" ? req.body.recipientName.trim() : "";
		const recipientEmail = typeof req.body?.recipientEmail === "string" ? req.body.recipientEmail.trim().toLowerCase() : "";
		const message = typeof req.body?.message === "string" ? req.body.message.trim() : "";
		if (recipientName.length > 120 || recipientEmail.length > 254 || message.length > 500) {
			return res.status(400).json({ message: "Gift card recipient details are too long" });
		}
		if (recipientEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipientEmail)) {
			return res.status(400).json({ message: "Recipient email is invalid" });
		}

		let expiresAt;
		if (req.body?.expiresAt) {
			expiresAt = new Date(req.body.expiresAt);
			if (Number.isNaN(expiresAt.getTime()) || expiresAt <= new Date()) {
				return res.status(400).json({ message: "expiresAt must be a future date" });
			}
		}

		for (let retry = 0; retry < 5; retry += 1) {
			const code = createCode();
			try {
				const giftCard = await GiftCard.create({
					codeHash: hashGiftCardCode(code),
					codeLast4: code.slice(-4),
					currency,
					initialBalanceCents: cents,
					availableBalanceCents: cents,
					createdBy: req.user._id,
					...(recipientName ? { recipientName } : {}),
					...(recipientEmail ? { recipientEmail } : {}),
					...(message ? { message } : {}),
					...(expiresAt ? { expiresAt } : {}),
				});

				return res.status(201).json({
					giftCard: {
						...giftCardView(giftCard),
						code,
					},
					message: "Gift card issued. This is the only time the full code will be returned.",
				});
			} catch (error) {
				if (error?.code !== 11000) throw error;
			}
		}

		return res.status(500).json({ message: "Could not generate a unique gift card code" });
	} catch (error) {
		console.error("Error issuing gift card:", error);
		return res.status(500).json({ message: "Could not issue gift card" });
	}
};

export const listGiftCards = async (_req, res) => {
	try {
		const giftCards = await GiftCard.find({}).sort({ createdAt: -1 }).limit(250).lean();
		return res.json({ giftCards: giftCards.map(giftCardView) });
	} catch (error) {
		console.error("Error listing gift cards:", error);
		return res.status(500).json({ message: "Could not list gift cards" });
	}
};

export const checkGiftCardBalance = async (req, res) => {
	try {
		const code = normalizeGiftCardCode(req.body?.code);
		if (!code || code.length > 128) {
			return res.status(400).json({ message: "Gift card code is required" });
		}

		const now = new Date();
		const giftCard = await GiftCard.findOne({
			codeHash: hashGiftCardCode(code),
			status: "active",
			$or: [{ expiresAt: null }, { expiresAt: { $exists: false } }, { expiresAt: { $gt: now } }],
		}).lean();

		if (!giftCard) {
			return res.status(404).json({ message: "Gift card is invalid or expired" });
		}

		return res.json({
			valid: giftCard.availableBalanceCents > 0,
			code,
			balance: giftCard.availableBalanceCents / 100,
			last4: giftCard.codeLast4,
			currency: giftCard.currency,
			availableBalance: giftCard.availableBalanceCents / 100,
			expiresAt: giftCard.expiresAt || null,
		});
	} catch (error) {
		console.error("Error checking gift card balance:", error);
		return res.status(500).json({ message: "Could not check gift card balance" });
	}
};

export const disableGiftCard = async (req, res) => {
	try {
		if (!mongoose.isValidObjectId(req.params.id)) {
			return res.status(400).json({ message: "Invalid gift card ID" });
		}

		const giftCard = await GiftCard.findByIdAndUpdate(
			req.params.id,
			{ $set: { status: "disabled" } },
			{ new: true }
		);
		if (!giftCard) return res.status(404).json({ message: "Gift card not found" });

		return res.json({ giftCard: giftCardView(giftCard) });
	} catch (error) {
		console.error("Error disabling gift card:", error);
		return res.status(500).json({ message: "Could not disable gift card" });
	}
};
