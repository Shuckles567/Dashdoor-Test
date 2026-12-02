import Redis from "ioredis";
import dotenv from "dotenv";

dotenv.config();

export const redis = new Redis(process.env.UPSTASH_REDIS_URL || "redis://127.0.0.1:6379", {
	maxRetriesPerRequest: 2,
	connectTimeout: 10_000,
	retryStrategy: (attempt) => Math.min(attempt * 100, 2_000),
});

redis.on("error", (error) => {
	console.warn("Redis connection error:", error.message);
});
