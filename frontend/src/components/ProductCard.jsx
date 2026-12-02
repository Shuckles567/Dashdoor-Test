import { useState } from "react";
import { Heart, Plus } from "lucide-react";
import { formatCurrency } from "../data";

function ProductCard({ product, onAdd }) {
	const [liked, setLiked] = useState(false);

	return (
		<article className="product-card">
			<div className="product-image-wrap">
				<img src={product.image} alt={product.name} className="product-image" loading="lazy" />
				{product.badge && <span className="product-badge">{product.badge}</span>}
				<button
					className={`product-wishlist ${liked ? "product-wishlist-active" : ""}`}
					onClick={() => setLiked((current) => !current)}
					aria-label={liked ? `Remove ${product.name} from wishlist` : `Add ${product.name} to wishlist`}
				>
					<Heart size={17} fill={liked ? "currentColor" : "none"} />
				</button>
			</div>
			<div className="product-details">
				<div className="product-meta">
					<span>{product.categoryLabel}</span>
					<span>{product.color}</span>
				</div>
				<h3>{product.name}</h3>
				<div className="product-bottom-row">
					<div className="price-row">
						<span className="product-price">{formatCurrency(product.price)}</span>
						{product.compareAt && <span className="product-compare">{formatCurrency(product.compareAt)}</span>}
					</div>
					<button className="add-product-button" onClick={() => onAdd(product)} aria-label={`Add ${product.name} to cart`}>
						<Plus size={18} />
					</button>
				</div>
			</div>
		</article>
	);
}

export default ProductCard;
