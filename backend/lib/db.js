import mongoose from "mongoose";

export const connectDB = async () => {
	try {
		if (!process.env.MONGO_URI) throw new Error("MONGO_URI is required");
		const conn = await mongoose.connect(process.env.MONGO_URI, {
			serverSelectionTimeoutMS: 10_000,
		});
		console.log(`MongoDB connected: ${conn.connection.host}`);
		return conn;
	} catch (error) {
		console.error("Error connecting to MongoDB:", error.message);
		throw error;
	}
};
