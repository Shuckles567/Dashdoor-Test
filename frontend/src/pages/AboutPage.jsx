import { ArrowRight, Check } from "lucide-react";
import { Link } from "react-router-dom";

function AboutPage() {
	return (
		<div className="page-container about-page">
			<section className="about-hero">
				<p className="eyebrow">DashDoor / 2026</p>
				<h1>Better openings,<br /><em>made simple.</em></h1>
				<p className="about-lede">DashDoor is a straightforward way to browse, compare, and order doors for homes, businesses, and the people building them.</p>
			</section>
			<section className="about-grid">
				<div className="about-image"><img src="/dashdoor-interior.webp" alt="A warm oak interior door in a finished home" /></div>
				<div className="about-copy">
					<p className="eyebrow">The DashDoor approach</p>
					<h2>Make the complex<br /><em>feel organized.</em></h2>
					<p>We start with the details that make door buying slow: unclear specs, scattered options, and hard-to-compare pricing. Then we put the useful information where you need it.</p>
					<p>From a single replacement to a full commercial package, every product is organized to help you make a confident next move.</p>
					<ul className="check-list"><li><Check size={15} /> Clear product groups and specs</li><li><Check size={15} /> Residential and commercial options</li><li><Check size={15} /> A faster path from browse to order</li></ul>
					<Link to="/shop" className="text-link">Browse the door catalog <ArrowRight size={16} /></Link>
				</div>
			</section>
			<section className="about-statement"><p>“The right door changes how a space feels before anyone says a word.”</p><span>— DashDoor studio note 01</span></section>
		</div>
	);
}

export default AboutPage;
