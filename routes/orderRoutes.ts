import { Router } from 'express';
import {
  createOrder,
  confirmOrderPayment,
  listOrders,
  updateOrderStatus,
} from '../controllers/orderController.ts';
import { optionalAuth, requireAuth, requireAdmin } from '../middlewares/authMiddleware.ts';

const router = Router();

router.post('/', optionalAuth, createOrder);
router.post('/:id/pay', optionalAuth, confirmOrderPayment);
router.get('/', requireAuth, listOrders);
router.patch('/:id/status', requireAdmin, updateOrderStatus);

export default router;
