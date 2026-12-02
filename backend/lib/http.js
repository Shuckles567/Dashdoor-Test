import mongoose from "mongoose";

export class AppError extends Error {
	constructor(statusCode, message, details) {
		super(message);
		this.name = "AppError";
		this.statusCode = statusCode;
		this.details = details;
	}
}

export const assert = (condition, statusCode, message, details) => {
	if (!condition) throw new AppError(statusCode, message, details);
};

export const asyncHandler = (handler) => (req, res, next) => {
	Promise.resolve(handler(req, res, next)).catch(next);
};

export const isObjectId = (value) => typeof value === "string" && mongoose.isObjectIdOrHexString(value);

export const requiredString = (value, field, { min = 1, max = 255, normalize } = {}) => {
	assert(typeof value === "string", 400, `${field} must be a string`);
	let result = value.trim();
	assert(result.length >= min, 400, `${field} is required`);
	assert(result.length <= max, 400, `${field} must be at most ${max} characters`);
	if (normalize) result = normalize(result);
	return result;
};

export const optionalString = (value, field, options = {}) => {
	if (value === undefined || value === null || value === "") return undefined;
	return requiredString(value, field, options);
};

export const integerInRange = (value, field, { min = Number.MIN_SAFE_INTEGER, max = Number.MAX_SAFE_INTEGER } = {}) => {
	assert(Number.isInteger(value), 400, `${field} must be an integer`);
	assert(value >= min && value <= max, 400, `${field} must be between ${min} and ${max}`);
	return value;
};

export const moneyAmount = (value, field = "price") => {
	assert(typeof value === "number" && Number.isFinite(value), 400, `${field} must be a finite number`);
	assert(value > 0 && value <= 1_000_000, 400, `${field} must be greater than 0 and at most 1000000`);
	assert(Math.round(value * 100) === value * 100, 400, `${field} can have at most two decimal places`);
	return value;
};

export const normalizeCode = (value, field = "code") =>
	requiredString(value, field, { min: 4, max: 64, normalize: (input) => input.toUpperCase() });
