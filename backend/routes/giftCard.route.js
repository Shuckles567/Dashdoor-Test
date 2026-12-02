import express from "express";

import {
	checkGiftCardBalance,
	disableGiftCard,
	issueGiftCard,
	listGiftCards,
} from "../controllers/giftCard.controller.js";
import { adminRoute, protectRoute } from "../middleware/auth.middleware.js";

const router = express.Router();

router.post("/balance", protectRoute, checkGiftCardBalance);
router.post("/validate", protectRoute, checkGiftCardBalance);
router.get("/", protectRoute, adminRoute, listGiftCards);
router.post("/", protectRoute, adminRoute, issueGiftCard);
router.patch("/:id/disable", protectRoute, adminRoute, disableGiftCard);

export default router;
