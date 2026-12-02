import { useMemo, useState } from "react";
import { ArrowDownUp, ChevronDown, SlidersHorizontal } from "lucide-react";
import { Link, useLocation, useParams } from "react-router-dom";
import ProductCard from "../components/ProductCard";
import { categories, categoryBySlug } from "../data";

function CatalogPage({ products, onAdd }) {
	const { slug } = useParams();
	const location = useLocation();
	const [sort, setSort] = useState("featured");
	const query = new URLSearchParams(location.search).get("q")?.trim() || "";
	const category = slug ? categoryBySlug[slug] : null;

	const visibleProducts = useMemo(() => {
		let filtered = products.filter((product) => {
			const matchesCategory = !slug || product.category === slug;
			const searchable = `${product.name} ${product.categoryLabel} ${product.color}`.toLowerCase();
			return matchesCategory && (!query || searchable.includes(query.toLowerCase()));
		});

		if (sort === "price-low") filtered = [...filtered].sort((a, b) => a.price - b.price);
		if (sort === "price-high") filtered = [...filtered].sort((a, b) => b.price - a.price);
		if (sort === "name") filtered = [...filtered].sort((a, b) => a.name.localeCompare(b.name));
		return filtered;
	}, [products, query, slug, sort]);

	const title = query ? `Results for “${query}”` : category?.name || "All pieces";
	const description = query
		? `${visibleProducts.length} pieces matched your search.`
		: category?.description || "The complete DashDoor catalog, arranged to make door buying simple.";

	return (
		<div className="page-container catalog-page">
			<div className="catalog-header">
				<div>
					<div className="breadcrumb"><Link to="/">Home</Link><span>/</span><span>{category?.shortName || (query ? "Search" : "Shop")}</span></div>
					<p className="eyebrow">{category ? category.count : `${products.length} pieces`}</p>
					<h1>{title}</h1>
					<p className="catalog-description">{description}</p>
				</div>
				<div className="catalog-header-note"><span>D</span><p>Clear options<br />for every opening.</p></div>
			</div>

			<div className="catalog-toolbar">
				<div className="catalog-filters">
					<span className="filter-label"><SlidersHorizontal size={15} /> Filter by</span>
					<Link className={!slug ? "filter-chip filter-chip-active" : "filter-chip"} to="/shop">All</Link>
					{categories.slice(0, 4).map((item) => (
						<Link key={item.slug} className={slug === item.slug ? "filter-chip filter-chip-active" : "filter-chip"} to={`/category/${item.slug}`}>
							{item.shortName}
						</Link>
					))}
				</div>
				<label className="sort-select"><ArrowDownUp size={15} /><span>Sort</span><select value={sort} onChange={(event) => setSort(event.target.value)} aria-label="Sort products">
					<option value="featured">Featured</option><option value="price-low">Price: low to high</option><option value="price-high">Price: high to low</option><option value="name">Name</option>
				</select><ChevronDown size={14} /></label>
			</div>

			{visibleProducts.length ? (
				<div className="product-grid catalog-grid">{visibleProducts.map((product) => <ProductCard key={product.id} product={product} onAdd={onAdd} />)}</div>
			) : (
				<div className="empty-state"><div className="empty-state-mark">W</div><h2>No pieces found.</h2><p>Try another search or browse the full collection.</p><Link to="/shop" className="button button-primary">View all pieces</Link></div>
			)}
		</div>
	);
}

export default CatalogPage;
