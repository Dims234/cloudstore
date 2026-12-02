import { Router } from 'express';
import { getDashboardAnalytics } from '../controllers/analyticsController.ts';
import { requireAdmin } from '../middlewares/authMiddleware.ts';

const router = Router();

router.get('/', requireAdmin, getDashboardAnalytics);

export default router;
