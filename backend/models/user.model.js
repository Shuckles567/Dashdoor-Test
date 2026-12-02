import mongoose from "mongoose";
import bcrypt from "bcryptjs";

const userSchema = new mongoose.Schema(
		{
			name: {
				type: String,
				required: [true, "Name is required"],
				trim: true,
				minlength: [2, "Name must be at least 2 characters long"],
				maxlength: [80, "Name must be at most 80 characters long"],
			},
		email: {
			type: String,
			required: [true, "Email is required"],
			unique: true,
				lowercase: true,
				trim: true,
				maxlength: [254, "Email must be at most 254 characters long"],
				match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "Email is invalid"],
			},
		password: {
			type: String,
			required: [true, "Password is required"],
				minlength: [6, "Password must be at least 6 characters long"],
				maxlength: [72, "Password must be at most 72 characters long"],
				select: false,
			},
			cartItems: [
				{
					_id: false,
					quantity: {
						type: Number,
						default: 1,
						required: true,
						min: 1,
						max: 99,
						validate: {
							validator: Number.isInteger,
							message: "Cart quantity must be an integer",
						},
					},
					product: {
						type: mongoose.Schema.Types.ObjectId,
						ref: "Product",
						required: true,
					},
				},
			],
		role: {
			type: String,
			enum: ["customer", "admin"],
			default: "customer",
		},
	},
		{
			timestamps: true,
			toJSON: {
				transform: (_document, result) => {
					delete result.password;
					return result;
				},
			},
		}
);

userSchema.path("cartItems").validate((items) => items.length <= 100, "Cart cannot contain more than 100 products");

// Pre-save hook to hash password before saving to database
userSchema.pre("save", async function (next) {
	if (!this.isModified("password")) return next();

	try {
		const salt = await bcrypt.genSalt(10);
		this.password = await bcrypt.hash(this.password, salt);
		next();
	} catch (error) {
		next(error);
	}
});

userSchema.methods.comparePassword = async function (password) {
	return bcrypt.compare(password, this.password);
};

const User = mongoose.model("User", userSchema);

export default User;
