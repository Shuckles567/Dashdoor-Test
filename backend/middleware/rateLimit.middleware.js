import { redis } from "../lib/redis.js";

export const rateLimit = ({ windowSeconds = 60, max = 30, prefix = "api" } = {}) => async (req, res, next) => {
	const identity = req.user?._id?.toString() || req.ip || req.socket.remoteAddress || "unknown";
	const bucket = Math.floor(Date.now() / (windowSeconds * 1000));
	const key = `rate_limit:${prefix}:${identity}:${bucket}`;

	try {
		const results = await redis.multi().incr(key).expire(key, windowSeconds + 1).exec();
		const count = Number(results?.[0]?.[1] || 0);
		res.setHeader("RateLimit-Limit", String(max));
		res.setHeader("RateLimit-Remaining", String(Math.max(0, max - count)));
		res.setHeader("RateLimit-Reset", String((bucket + 1) * windowSeconds));
		if (count > max) {
			res.setHeader("Retry-After", String(windowSeconds));
			return res.status(429).json({ message: "Too many requests. Please try again later." });
		}
	} catch (error) {
		// Availability of the storefront should not depend on rate-limit bookkeeping.
		console.warn("Rate-limit store unavailable:", error.message);
	}

	next();
};
