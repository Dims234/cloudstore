import { Router } from 'express';
import {
  listProducts,
  getProductById,
  createProduct,
  updateProduct,
  deleteProduct,
} from '../controllers/productController.ts';
import { requireAdmin } from '../middlewares/authMiddleware.ts';
import { handleProductImageUpload } from '../middlewares/uploadMiddleware.ts';

const router = Router();

router.get('/', listProducts);
router.get('/:id', getProductById);
router.post('/', requireAdmin, handleProductImageUpload, createProduct);
router.put('/:id', requireAdmin, handleProductImageUpload, updateProduct);
router.delete('/:id', requireAdmin, deleteProduct);

export default router;
