import { Router } from 'express';
import {
  register,
  login,
  getAdminStatus,
  claimAdmin,
  getMe,
} from '../controllers/authController.ts';
import { requireAuth } from '../middlewares/authMiddleware.ts';

const router = Router();

router.get('/admin-status', getAdminStatus);
router.post('/claim-admin', claimAdmin);
router.post('/register', register);
router.post('/login', login);
router.get('/me', requireAuth, getMe);

export default router;
