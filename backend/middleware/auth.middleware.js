import jwt from "jsonwebtoken";

import { AppError } from "../lib/http.js";
import User from "../models/user.model.js";

const TOKEN_ISSUER = "dashdoor-api";
const TOKEN_AUDIENCE = "dashdoor-web";

export const protectRoute = async (req, _res, next) => {
	const accessToken = req.cookies?.accessToken;
	if (!accessToken) return next(new AppError(401, "No access token provided"));

	let decoded;
	try {
		decoded = jwt.verify(accessToken, process.env.ACCESS_TOKEN_SECRET, {
			issuer: TOKEN_ISSUER,
			audience: TOKEN_AUDIENCE,
		});
	} catch (_error) {
		return next(new AppError(401, "Invalid or expired access token"));
	}

	if (decoded.tokenType !== "access" || !decoded.userId) return next(new AppError(401, "Invalid access token"));

	try {
		const user = await User.findById(decoded.userId);
		if (!user) return next(new AppError(401, "User no longer exists"));
		req.user = user;
		return next();
	} catch (error) {
		return next(error);
	}
};

export const adminRoute = (req, _res, next) => {
	if (req.user?.role === "admin") return next();
	return next(new AppError(403, "Admin access required"));
};
