import { createHash, randomUUID, timingSafeEqual } from "crypto";
import jwt from "jsonwebtoken";

import { AppError, assert, requiredString } from "../lib/http.js";
import { redis } from "../lib/redis.js";
import User from "../models/user.model.js";

const ACCESS_COOKIE = "accessToken";
const REFRESH_COOKIE = "refreshToken";
const ACCESS_TTL_SECONDS = 15 * 60;
const REFRESH_TTL_SECONDS = 7 * 24 * 60 * 60;
const TOKEN_ISSUER = "dashdoor-api";
const TOKEN_AUDIENCE = "dashdoor-web";

const cookieOptions = (maxAge) => {
	const configuredSameSite = ["strict", "lax", "none"].includes(process.env.COOKIE_SAME_SITE)
		? process.env.COOKIE_SAME_SITE
		: "strict";
	return {
		httpOnly: true,
		secure: process.env.NODE_ENV === "production" || configuredSameSite === "none",
		sameSite: configuredSameSite,
		path: "/",
		maxAge,
	};
};

const tokenHash = (token) => createHash("sha256").update(token).digest("hex");
const refreshKey = (userId, tokenId) => `refresh_token:${userId}:${tokenId}`;

const generateTokens = (userId) => {
	const accessToken = jwt.sign(
		{ userId: userId.toString(), tokenType: "access" },
		process.env.ACCESS_TOKEN_SECRET,
		{ expiresIn: ACCESS_TTL_SECONDS, issuer: TOKEN_ISSUER, audience: TOKEN_AUDIENCE, jwtid: randomUUID() }
	);
	const refreshToken = jwt.sign(
		{ userId: userId.toString(), tokenType: "refresh" },
		process.env.REFRESH_TOKEN_SECRET,
		{ expiresIn: REFRESH_TTL_SECONDS, issuer: TOKEN_ISSUER, audience: TOKEN_AUDIENCE, jwtid: randomUUID() }
	);
	return { accessToken, refreshToken };
};

const storeRefreshToken = async (refreshToken) => {
	const decoded = jwt.decode(refreshToken);
	await redis.set(refreshKey(decoded.userId, decoded.jti), tokenHash(refreshToken), "EX", REFRESH_TTL_SECONDS);
};

const consumeRefreshToken = async (decoded, refreshToken) => {
	const key = refreshKey(decoded.userId, decoded.jti);
	const expectedHash = tokenHash(refreshToken);
	const storedHash = await redis.get(key);
	if (!storedHash) return false;

	const storedBuffer = Buffer.from(storedHash);
	const expectedBuffer = Buffer.from(expectedHash);
	if (storedBuffer.length !== expectedBuffer.length || !timingSafeEqual(storedBuffer, expectedBuffer)) return false;

	const deleted = await redis.eval(
		"if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) else return 0 end",
		1,
		key,
		expectedHash
	);
	return deleted === 1;
};

const setCookies = (res, accessToken, refreshToken) => {
	res.cookie(ACCESS_COOKIE, accessToken, cookieOptions(ACCESS_TTL_SECONDS * 1000));
	res.cookie(REFRESH_COOKIE, refreshToken, cookieOptions(REFRESH_TTL_SECONDS * 1000));
};

const clearCookies = (res) => {
	const options = cookieOptions(0);
	delete options.maxAge;
	res.clearCookie(ACCESS_COOKIE, options);
	res.clearCookie(REFRESH_COOKIE, options);
};

const normalizeEmail = (value) => {
	const email = requiredString(value, "email", { max: 254, normalize: (input) => input.toLowerCase() });
	assert(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), 400, "Email is invalid");
	return email;
};

const validatePassword = (value) => {
	assert(typeof value === "string", 400, "password must be a string");
	assert(value.length >= 6, 400, "Password must be at least 6 characters long");
	assert(Buffer.byteLength(value, "utf8") <= 72, 400, "Password must be at most 72 bytes long");
	return value;
};

const publicUser = (user) => ({
	_id: user._id,
	name: user.name,
	email: user.email,
	role: user.role,
});

export const signup = async (req, res, next) => {
	try {
		const name = requiredString(req.body?.name, "name", { min: 2, max: 80 });
		const email = normalizeEmail(req.body?.email);
		const password = validatePassword(req.body?.password);

		if (await User.exists({ email })) throw new AppError(409, "An account with that email already exists");
		const user = await User.create({ name, email, password });

		const { accessToken, refreshToken } = generateTokens(user._id);
		await storeRefreshToken(refreshToken);
		setCookies(res, accessToken, refreshToken);
		res.status(201).json(publicUser(user));
	} catch (error) {
		next(error);
	}
};

export const login = async (req, res, next) => {
	try {
		const email = normalizeEmail(req.body?.email);
		assert(typeof req.body?.password === "string", 400, "password must be a string");

		const user = await User.findOne({ email }).select("+password");
		if (!user || !(await user.comparePassword(req.body.password))) {
			throw new AppError(401, "Invalid email or password");
		}

		const { accessToken, refreshToken } = generateTokens(user._id);
		await storeRefreshToken(refreshToken);
		setCookies(res, accessToken, refreshToken);
		res.json(publicUser(user));
	} catch (error) {
		next(error);
	}
};

export const logout = async (req, res) => {
	const refreshToken = req.cookies?.[REFRESH_COOKIE];
	if (refreshToken) {
		try {
			const decoded = jwt.verify(refreshToken, process.env.REFRESH_TOKEN_SECRET, {
				ignoreExpiration: true,
				issuer: TOKEN_ISSUER,
				audience: TOKEN_AUDIENCE,
			});
			if (decoded.tokenType === "refresh" && decoded.jti) {
				await redis.del(refreshKey(decoded.userId, decoded.jti));
			}
		} catch (error) {
			// An invalid/expired cookie should never prevent local logout.
			console.warn("Could not revoke refresh token during logout:", error.message);
		}
	}

	clearCookies(res);
	res.json({ message: "Logged out successfully" });
};

export const refreshToken = async (req, res, next) => {
	try {
		const currentToken = req.cookies?.[REFRESH_COOKIE];
		if (!currentToken) throw new AppError(401, "No refresh token provided");

		let decoded;
		try {
			decoded = jwt.verify(currentToken, process.env.REFRESH_TOKEN_SECRET, {
				issuer: TOKEN_ISSUER,
				audience: TOKEN_AUDIENCE,
			});
		} catch (_error) {
			clearCookies(res);
			throw new AppError(401, "Invalid or expired refresh token");
		}

		if (decoded.tokenType !== "refresh" || !decoded.jti) throw new AppError(401, "Invalid refresh token");
		if (!(await consumeRefreshToken(decoded, currentToken))) {
			clearCookies(res);
			throw new AppError(401, "Refresh token has already been used or revoked");
		}
		if (!(await User.exists({ _id: decoded.userId }))) {
			clearCookies(res);
			throw new AppError(401, "User no longer exists");
		}

		const tokens = generateTokens(decoded.userId);
		await storeRefreshToken(tokens.refreshToken);
		setCookies(res, tokens.accessToken, tokens.refreshToken);
		res.json({ message: "Token refreshed successfully" });
	} catch (error) {
		next(error);
	}
};

export const getProfile = (req, res) => {
	res.json(publicUser(req.user));
};
