import mongoose from "mongoose";

const productSchema = new mongoose.Schema(
	{
			name: {
				type: String,
				required: true,
				trim: true,
				minlength: 2,
				maxlength: 160,
			},
		description: {
			type: String,
				required: true,
				trim: true,
				minlength: 10,
				maxlength: 5000,
			},
		price: {
			type: Number,
				min: 0.01,
				max: 1_000_000,
				required: true,
				validate: {
					validator: (value) => Number.isFinite(value) && Math.round(value * 100) === value * 100,
					message: "Price must be a finite amount with at most two decimal places",
				},
			},
		image: {
			type: String,
				required: [true, "Image is required"],
			},
			imagePublicId: {
				type: String,
				select: false,
			},
			category: {
				type: String,
				required: true,
				trim: true,
				lowercase: true,
				maxlength: 80,
			},
			color: {
				type: String,
				trim: true,
				maxlength: 80,
			},
		isFeatured: {
			type: Boolean,
			default: false,
		},
	},
	{ timestamps: true }
);

productSchema.index({ category: 1, createdAt: -1 });
productSchema.index({ isFeatured: 1, createdAt: -1 });

const Product = mongoose.model("Product", productSchema);

export default Product;
