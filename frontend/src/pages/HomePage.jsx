import { ArrowDownRight, ArrowRight, Check, Play } from "lucide-react";
import { Link } from "react-router-dom";
import CategoryTile from "../components/CategoryTile";
import ProductCard from "../components/ProductCard";
import { categories } from "../data";

function HomePage({ products, onAdd }) {
	const markedFeatured = products.filter((product) => product.isFeatured || product.badge);
	const featured = (markedFeatured.length ? markedFeatured : products).slice(0, 4);

	return (
		<div>
			<section className="hero-section page-container">
				<div className="hero-copy">
					<p className="eyebrow">DashDoor / Residential + Trade</p>
					<h1>
						Make an entrance.
						<span>Built to last.</span>
					</h1>
					<p className="hero-description">
						Doors, hardware, and opening systems organized for the way you buy — clear options, dependable specs,
						and a faster path from idea to install.
					</p>
					<div className="hero-actions">
						<Link to="/shop" className="button button-primary">
							Browse doors <ArrowRight size={17} />
						</Link>
						<Link to="/about" className="text-link">
							Why DashDoor <ArrowDownRight size={16} />
						</Link>
					</div>
					<div className="hero-note">
						<span className="note-check"><Check size={14} /></span>
						<span>Residential, commercial, and trade-ready.</span>
					</div>
				</div>

				<div className="hero-art" aria-label="DashDoor exterior door feature">
					<div className="hero-art-main">
						<img src="/dashdoor-hero.webp" alt="A modern charcoal entry door in warm afternoon light" />
						<div className="hero-art-caption">
							<span>01 / 07</span>
							<span>Strong first impressions</span>
						</div>
					</div>
					<div className="hero-art-side">
						<img src="/door-glass.svg" alt="A glass patio door" />
						<div className="hero-side-card">
							<span className="eyebrow">The right opening</span>
							<strong>Open it often.</strong>
						</div>
					</div>
					<div className="hero-stamp">DD<span>/</span>25</div>
				</div>
			</section>

			<div className="marquee-strip">
				<div className="marquee-content"> 
<span>Clear choices</span><i /> <span>Built for the opening</span><i /> <span>Delivered with confidence</span><i />
                    <span>Clear choices</span><i /> <span>Built for the opening</span>

				</div>
			</div>

			<section className="page-container section-block categories-section" id="categories">
				<div className="section-heading split-heading">
					<div>
						<p className="eyebrow">01 / Product groups</p>
						<h2>Find the right<br /><em>opening.</em></h2>
					</div>
					<p className="section-intro">
						A clear edit of doors and hardware for homes, businesses, builders, and every project between.
					</p>
				</div>
				<div className="category-grid">
					{categories.map((category, index) => <CategoryTile category={category} index={index} key={category.slug} />)}
				</div>
			</section>

			<section className="page-container section-block featured-section" id="featured">
				<div className="section-heading section-heading-row">
					<div>
						<p className="eyebrow">02 / Ready to order</p>
						<h2>Project-ready <em>doors.</em></h2>
					</div>
						<Link to="/shop" className="text-link">View all products <ArrowRight size={16} /></Link>
				</div>
				<div className="product-grid product-grid-featured">
					{featured.map((product) => <ProductCard key={product.id} product={product} onAdd={onAdd} />)}
				</div>
			</section>

			<section className="editorial-banner page-container">
				<div className="editorial-banner-image"><img src="/dashdoor-patio.webp" alt="A lift-and-slide patio door opening to a garden" /></div>
				<div className="editorial-banner-copy">
					<p className="eyebrow">For the people building</p>
					<h2>Buy right.<br /><em>Build once.</em></h2>
					<p>From a single replacement to a full commercial order, DashDoor keeps the details together so your project can keep moving.</p>
					<Link to="/about" className="button button-light">See our approach <ArrowRight size={17} /></Link>
				</div>
			</section>

			<section className="newsletter-section page-container">
				<div>
					<p className="eyebrow">03 / Keep in touch</p>
					<h2>Better buying,<br /><em>in your inbox.</em></h2>
				</div>
				<form className="newsletter-form" onSubmit={(event) => event.preventDefault()}>
					<label htmlFor="newsletter-email">New products, trade pricing, and useful project notes.</label>
					<div className="newsletter-input-row">
						<input id="newsletter-email" type="email" placeholder="Your email address" required />
						<button type="submit" className="button button-primary">Subscribe <ArrowRight size={16} /></button>
					</div>
					<p className="form-footnote"><Play size={12} fill="currentColor" /> No noise. Unsubscribe anytime.</p>
				</form>
			</section>
		</div>
	);
}

export default HomePage;
