import { useState } from "react";
import { Link, NavLink } from "react-router-dom";
import { ArrowRight, Menu, Search, ShoppingCart, UserRound, X } from "lucide-react";

function SiteHeader({ cartCount, user, searchValue, onSearch, onLogout, showAdmin = false }) {
	const [mobileOpen, setMobileOpen] = useState(false);
	const [searchOpen, setSearchOpen] = useState(false);

	const submitSearch = (event) => {
		event.preventDefault();
		onSearch(searchValue);
		setMobileOpen(false);
		setSearchOpen(false);
	};

	const navClass = ({ isActive }) => `nav-link ${isActive ? "nav-link-active" : ""}`;

	return (
		<>
			<div className="announcement-bar">
				<p>Fast delivery on in-stock doors</p>
				<span>Trade pricing available.</span>
			</div>

			<header className="site-header">
				<div className="header-inner">
					<Link to="/" className="brand" onClick={() => setMobileOpen(false)}>
						<span className="brand-mark">D</span>
						<span className="brand-name">DashDoor<span>.</span></span>
					</Link>

					<nav className={`desktop-nav ${mobileOpen ? "desktop-nav-open" : ""}`} aria-label="Primary navigation">
						<NavLink to="/shop" className={navClass} onClick={() => setMobileOpen(false)}>
							Shop
						</NavLink>
						<NavLink to="/shop?sort=featured" className={navClass} onClick={() => setMobileOpen(false)}>
							Collections
						</NavLink>
						<NavLink to="/about" className={navClass} onClick={() => setMobileOpen(false)}>
							Our story
						</NavLink>
						{showAdmin && <NavLink to="/admin" className={navClass} onClick={() => setMobileOpen(false)}>Studio</NavLink>}
					</nav>

					<div className="header-actions">
						<form className={`header-search ${searchOpen ? "header-search-open" : ""}`} onSubmit={submitSearch}>
							<Search size={17} strokeWidth={1.8} />
							<input
								value={searchValue}
								onChange={(event) => onSearch(event.target.value, { submit: false })}
								placeholder="Search doors or styles"
								aria-label="Search products"
							/>
						</form>
						<button
							className="icon-button search-toggle"
							onClick={() => setSearchOpen((current) => !current)}
							aria-label="Toggle search"
						>
							{searchOpen ? <X size={19} /> : <Search size={19} />}
						</button>
						{user ? (
							<button className="user-control" onClick={onLogout} title="Sign out">
								<span className="user-avatar">{user.name?.slice(0, 1).toUpperCase() || "D"}</span>
								<span className="user-name">{user.name || "Account"}</span>
							</button>
						) : (
							<Link to="/login" className="account-link" aria-label="Sign in">
								<UserRound size={19} />
								<span>Sign in</span>
							</Link>
						)}
						<Link to="/cart" className="bag-link" aria-label={`Cart with ${cartCount} items`}>
							<ShoppingCart size={20} strokeWidth={1.8} />
							{cartCount > 0 && <span className="bag-count">{cartCount}</span>}
						</Link>
						<button
							className="icon-button mobile-menu-toggle"
							onClick={() => setMobileOpen((current) => !current)}
							aria-label="Toggle menu"
						>
							{mobileOpen ? <X size={21} /> : <Menu size={21} />}
						</button>
					</div>
				</div>

				{mobileOpen && (
					<div className="mobile-nav-panel">
						<NavLink to="/shop" className={navClass} onClick={() => setMobileOpen(false)}>
							Shop <ArrowRight size={16} />
						</NavLink>
						<NavLink to="/shop?sort=featured" className={navClass} onClick={() => setMobileOpen(false)}>
							Collections <ArrowRight size={16} />
						</NavLink>
						<NavLink to="/about" className={navClass} onClick={() => setMobileOpen(false)}>
							Our story <ArrowRight size={16} />
						</NavLink>
						{showAdmin && <NavLink to="/admin" className={navClass} onClick={() => setMobileOpen(false)}>Studio <ArrowRight size={16} /></NavLink>}
					</div>
				)}
			</header>
		</>
	);
}

export default SiteHeader;
