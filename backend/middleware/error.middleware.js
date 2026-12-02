import { randomUUID } from "crypto";
import { AppError } from "../lib/http.js";

export const requestContext = (req, res, next) => {
	req.requestId = req.get("x-request-id") || randomUUID();
	res.setHeader("x-request-id", req.requestId);
	next();
};

export const securityHeaders = (_req, res, next) => {
	res.setHeader("X-Content-Type-Options", "nosniff");
	res.setHeader("X-Frame-Options", "DENY");
	res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
	res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
	next();
};

export const enforceTrustedOrigin = (req, res, next) => {
	if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();

	const origin = req.get("origin");
	if (!origin) return next();

	const allowedOrigins = new Set(
		[process.env.CLIENT_URL, process.env.ADDITIONAL_CLIENT_URL]
			.filter(Boolean)
			.flatMap((value) => value.split(","))
			.map((value) => value.trim().replace(/\/$/, ""))
	);

	if (allowedOrigins.has(origin.replace(/\/$/, ""))) return next();
	return next(new AppError(403, "Request origin is not allowed"));
};

export const apiNotFound = (req, _res, next) => {
	next(new AppError(404, `API route not found: ${req.method} ${req.originalUrl}`));
};

export const errorHandler = (error, req, res, next) => {
	if (res.headersSent) return next(error);

	let statusCode = error.statusCode || 500;
	let message = error.message || "Internal server error";
	let details = error.details;

	if (error?.name === "ValidationError") {
		statusCode = 400;
		message = "Validation failed";
		details = Object.values(error.errors || {}).map((item) => item.message);
	} else if (error?.name === "CastError") {
		statusCode = 400;
		message = `Invalid ${error.path}`;
	} else if (error?.code === 11000) {
		statusCode = 409;
		const field = Object.keys(error.keyPattern || error.keyValue || {})[0];
		message = field ? `${field} already exists` : "A unique value already exists";
	} else if (error instanceof SyntaxError && Object.prototype.hasOwnProperty.call(error, "body")) {
		statusCode = 400;
		message = "Invalid JSON body";
	}

	if (statusCode >= 500) {
		console.error(`[${req.requestId || "no-request-id"}]`, error);
		message = "Internal server error";
		details = undefined;
	}

	const body = { message, requestId: req.requestId };
	if (details !== undefined) body.details = details;
	res.status(statusCode).json(body);
};
