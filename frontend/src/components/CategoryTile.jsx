import { ArrowUpRight } from "lucide-react";
import { Link } from "react-router-dom";

function CategoryTile({ category, index }) {
	return (
		<Link to={`/category/${category.slug}`} className={`category-tile category-tile-${index + 1}`}>
			<img src={category.image} alt={category.name} loading="lazy" />
			<div className="category-shade" />
			<div className="category-tile-top">
				<span>0{index + 1}</span>
				<ArrowUpRight size={19} strokeWidth={1.6} />
			</div>
			<div className="category-tile-bottom">
				<div>
					<p className="eyebrow eyebrow-light">{category.count}</p>
					<h3>{category.name}</h3>
				</div>
				<p className="category-tile-description">{category.description}</p>
			</div>
		</Link>
	);
}

export default CategoryTile;
