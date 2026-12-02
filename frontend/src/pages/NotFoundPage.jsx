import { ArrowLeft } from "lucide-react";
import { Link } from "react-router-dom";

function NotFoundPage() {
	return <div className="page-container empty-state not-found"><div className="empty-state-mark">404</div><p className="eyebrow">Wrong turn</p><h1>This page took<br /><em>the long way home.</em></h1><Link to="/" className="button button-primary"><ArrowLeft size={16} /> Back to home</Link></div>;
}

export default NotFoundPage;
