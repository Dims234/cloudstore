import { Request, Response } from 'express';
import { RowDataPacket } from 'mysql2/promise';
import {
  getDbMode,
  mysqlQuery,
  mysqlExecute,
  readLocalState,
  runLocalTransaction,
  ProductRecord,
} from '../config/database.ts';
import { uploadProductImage, deleteProductImage } from '../services/storageService.ts';

interface ProductRow extends RowDataPacket {
  id: number;
  category_id: number;
  category_name: string;
  sku: string;
  name: string;
  description: string;
  price: number;
  stock: number;
  image_url: string;
  image_key: string | null;
  created_at: string;
  updated_at: string;
}

export async function listProducts(req: Request, res: Response): Promise<void> {
  try {
    const search = String(req.query.search || '').trim();
    const categoryId = req.query.category_id ? Number(req.query.category_id) : null;
    const stockFilter = String(req.query.stock || 'all').trim(); // all | available | low | out
    const page = Math.max(1, Math.floor(Number(req.query.page || 1)) || 1);
    const limit = Math.min(50, Math.max(1, Math.floor(Number(req.query.limit || 6)) || 6));
    const offset = (page - 1) * limit;

    if (getDbMode() === 'mysql') {
      const whereClauses: string[] = [];
      const params: Array<string | number> = [];

      if (search) {
        whereClauses.push('(p.name LIKE ? OR p.sku LIKE ? OR p.description LIKE ?)');
        const q = `%${search}%`;
        params.push(q, q, q);
      }

      if (categoryId && Number.isInteger(categoryId)) {
        whereClauses.push('p.category_id = ?');
        params.push(categoryId);
      }

      if (stockFilter === 'available') {
        whereClauses.push('p.stock > 0');
      } else if (stockFilter === 'low') {
        whereClauses.push('p.stock > 0 AND p.stock < 5');
      } else if (stockFilter === 'out') {
        whereClauses.push('p.stock = 0');
      }

      const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

      const countRows = await mysqlQuery<RowDataPacket[]>(
        `SELECT COUNT(*) AS total FROM products p ${whereSql}`,
        params
      );
      const total = Number(countRows[0]?.total || 0);

      const rows = await mysqlQuery<ProductRow[]>(
        `
        SELECT
          p.id, p.category_id, c.name AS category_name,
          p.sku, p.name, p.description, p.price, p.stock,
          p.image_url, p.image_key, p.created_at, p.updated_at
        FROM products p
        INNER JOIN categories c ON c.id = p.category_id
        ${whereSql}
        ORDER BY p.id DESC
        LIMIT ${limit} OFFSET ${offset}
      `,
        params
      );

      res.json({
        products: rows.map((r) => ({
          ...r,
          price: Number(r.price),
          stock: Number(r.stock),
        })),
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.max(1, Math.ceil(total / limit)),
        },
      });
      return;
    }

    const state = readLocalState();
    const categoryMap = new Map(state.categories.map((c) => [c.id, c.name]));

    let filtered = state.products.map((p) => ({
      ...p,
      category_name: categoryMap.get(p.category_id) || 'Uncategorized',
    }));

    if (search) {
      const q = search.toLowerCase();
      filtered = filtered.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q)
      );
    }

    if (categoryId && Number.isInteger(categoryId)) {
      filtered = filtered.filter((p) => p.category_id === categoryId);
    }

    if (stockFilter === 'available') {
      filtered = filtered.filter((p) => p.stock > 0);
    } else if (stockFilter === 'low') {
      filtered = filtered.filter((p) => p.stock > 0 && p.stock < 5);
    } else if (stockFilter === 'out') {
      filtered = filtered.filter((p) => p.stock === 0);
    }

    filtered.sort((a, b) => b.id - a.id);

    const total = filtered.length;
    const paginated = filtered.slice(offset, offset + limit);

    res.json({
      products: paginated,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (err) {
    console.error('[ProductController] listProducts error:', err);
    res.status(500).json({ error: 'Gagal memuat daftar produk.' });
  }
}

export async function getProductById(req: Request, res: Response): Promise<void> {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'ID produk tidak valid.' });
      return;
    }

    if (getDbMode() === 'mysql') {
      const rows = await mysqlQuery<ProductRow[]>(
        `
        SELECT
          p.id, p.category_id, c.name AS category_name,
          p.sku, p.name, p.description, p.price, p.stock,
          p.image_url, p.image_key, p.created_at, p.updated_at
        FROM products p
        INNER JOIN categories c ON c.id = p.category_id
        WHERE p.id = ?
        LIMIT 1
      `,
        [id]
      );
      if (rows.length === 0) {
        res.status(404).json({ error: 'Produk tidak ditemukan.' });
        return;
      }
      res.json({
        product: {
          ...rows[0],
          price: Number(rows[0].price),
          stock: Number(rows[0].stock),
        },
      });
      return;
    }

    const state = readLocalState();
    const product = state.products.find((p) => p.id === id);
    if (!product) {
      res.status(404).json({ error: 'Produk tidak ditemukan.' });
      return;
    }
    const category = state.categories.find((c) => c.id === product.category_id);
    res.json({
      product: {
        ...product,
        category_name: category?.name || 'Uncategorized',
      },
    });
  } catch (err) {
    console.error('[ProductController] getProductById error:', err);
    res.status(500).json({ error: 'Gagal memuat detail produk.' });
  }
}

export async function createProduct(req: Request, res: Response): Promise<void> {
  try {
    const name = String(req.body?.name || '').trim();
    const sku = String(req.body?.sku || '').trim().toUpperCase();
    const categoryId = Number(req.body?.category_id);
    const price = Number(req.body?.price);
    const stock = Number(req.body?.stock);
    const description = String(req.body?.description || '').trim();

    if (name.length < 2) {
      res.status(400).json({ error: 'Nama produk minimal 2 karakter.' });
      return;
    }
    if (sku.length < 3) {
      res.status(400).json({ error: 'SKU produk minimal 3 karakter.' });
      return;
    }
    if (!Number.isInteger(categoryId) || categoryId <= 0) {
      res.status(400).json({ error: 'Kategori produk wajib dipilih.' });
      return;
    }
    if (!Number.isFinite(price) || price < 0) {
      res.status(400).json({ error: 'Harga produk tidak valid.' });
      return;
    }
    if (!Number.isInteger(stock) || stock < 0) {
      res.status(400).json({ error: 'Stok produk harus berupa bilangan bulat >= 0.' });
      return;
    }
    if (description.length < 5) {
      res.status(400).json({ error: 'Deskripsi produk minimal 5 karakter.' });
      return;
    }

    let imageUrl = 'svg:hardware';
    let imageKey: string | null = null;

    if (req.file) {
      const uploaded = await uploadProductImage(req.file);
      imageUrl = uploaded.imageUrl;
      imageKey = uploaded.imageKey;
    }

    if (getDbMode() === 'mysql') {
      const catRows = await mysqlQuery<RowDataPacket[]>(
        'SELECT id, name FROM categories WHERE id = ? LIMIT 1',
        [categoryId]
      );
      if (catRows.length === 0) {
        if (req.file) await deleteProductImage(imageUrl, imageKey);
        res.status(404).json({ error: 'Kategori tidak ditemukan.' });
        return;
      }

      const skuRows = await mysqlQuery<RowDataPacket[]>(
        'SELECT id FROM products WHERE sku = ? LIMIT 1',
        [sku]
      );
      if (skuRows.length > 0) {
        if (req.file) await deleteProductImage(imageUrl, imageKey);
        res.status(409).json({ error: `SKU "${sku}" sudah digunakan produk lain.` });
        return;
      }

      const result = await mysqlExecute(
        `INSERT INTO products (category_id, sku, name, description, price, stock, image_url, image_key)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [categoryId, sku, name, description, price, stock, imageUrl, imageKey]
      );

      res.status(201).json({
        product: {
          id: result.insertId,
          category_id: categoryId,
          category_name: catRows[0].name,
          sku,
          name,
          description,
          price,
          stock,
          image_url: imageUrl,
          image_key: imageKey,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
      });
      return;
    }

    try {
      const created = await runLocalTransaction((state) => {
        const cat = state.categories.find((c) => c.id === categoryId);
        if (!cat) throw new Error('CATEGORY_NOT_FOUND');
        if (state.products.some((p) => p.sku.toUpperCase() === sku)) {
          throw new Error('DUPLICATE_SKU');
        }
        state.counters.products += 1;
        const now = new Date().toISOString();
        const product: ProductRecord = {
          id: state.counters.products,
          category_id: categoryId,
          sku,
          name,
          description,
          price,
          stock,
          image_url: imageUrl,
          image_key: imageKey,
          created_at: now,
          updated_at: now,
        };
        state.products.push(product);
        return { ...product, category_name: cat.name };
      });

      res.status(201).json({ product: created });
    } catch (txErr) {
      if (req.file) await deleteProductImage(imageUrl, imageKey);
      if (txErr instanceof Error) {
        if (txErr.message === 'CATEGORY_NOT_FOUND') {
          res.status(404).json({ error: 'Kategori tidak ditemukan.' });
          return;
        }
        if (txErr.message === 'DUPLICATE_SKU') {
          res.status(409).json({ error: `SKU "${sku}" sudah digunakan produk lain.` });
          return;
        }
      }
      throw txErr;
    }
  } catch (err) {
    console.error('[ProductController] createProduct error:', err);
    res.status(500).json({ error: 'Gagal menambahkan produk baru.' });
  }
}

export async function updateProduct(req: Request, res: Response): Promise<void> {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'ID produk tidak valid.' });
      return;
    }

    const name = String(req.body?.name || '').trim();
    const sku = String(req.body?.sku || '').trim().toUpperCase();
    const categoryId = Number(req.body?.category_id);
    const price = Number(req.body?.price);
    const stock = Number(req.body?.stock);
    const description = String(req.body?.description || '').trim();

    if (name.length < 2 || sku.length < 3 || !Number.isInteger(categoryId) || categoryId <= 0) {
      res.status(400).json({ error: 'Data produk (nama, SKU, kategori) tidak valid.' });
      return;
    }
    if (!Number.isFinite(price) || price < 0 || !Number.isInteger(stock) || stock < 0) {
      res.status(400).json({ error: 'Harga dan stok produk harus bernilai >= 0.' });
      return;
    }
    if (description.length < 5) {
      res.status(400).json({ error: 'Deskripsi produk minimal 5 karakter.' });
      return;
    }

    let newUpload: { imageUrl: string; imageKey: string | null } | null = null;
    if (req.file) {
      newUpload = await uploadProductImage(req.file);
    }

    if (getDbMode() === 'mysql') {
      const existingRows = await mysqlQuery<ProductRow[]>(
        'SELECT * FROM products WHERE id = ? LIMIT 1',
        [id]
      );
      if (existingRows.length === 0) {
        if (newUpload) await deleteProductImage(newUpload.imageUrl, newUpload.imageKey);
        res.status(404).json({ error: 'Produk tidak ditemukan.' });
        return;
      }

      const skuConflict = await mysqlQuery<RowDataPacket[]>(
        'SELECT id FROM products WHERE sku = ? AND id != ? LIMIT 1',
        [sku, id]
      );
      if (skuConflict.length > 0) {
        if (newUpload) await deleteProductImage(newUpload.imageUrl, newUpload.imageKey);
        res.status(409).json({ error: `SKU "${sku}" sudah digunakan produk lain.` });
        return;
      }

      const catRows = await mysqlQuery<RowDataPacket[]>(
        'SELECT id, name FROM categories WHERE id = ? LIMIT 1',
        [categoryId]
      );
      if (catRows.length === 0) {
        if (newUpload) await deleteProductImage(newUpload.imageUrl, newUpload.imageKey);
        res.status(404).json({ error: 'Kategori tidak ditemukan.' });
        return;
      }

      const existing = existingRows[0];
      const nextImageUrl = newUpload ? newUpload.imageUrl : existing.image_url;
      const nextImageKey = newUpload ? newUpload.imageKey : existing.image_key;

      await mysqlExecute(
        `UPDATE products
         SET category_id = ?, sku = ?, name = ?, description = ?, price = ?, stock = ?, image_url = ?, image_key = ?
         WHERE id = ?`,
        [categoryId, sku, name, description, price, stock, nextImageUrl, nextImageKey, id]
      );

      if (newUpload && existing.image_url) {
        await deleteProductImage(existing.image_url, existing.image_key);
      }

      res.json({
        product: {
          ...existing,
          category_id: categoryId,
          category_name: catRows[0].name,
          sku,
          name,
          description,
          price,
          stock,
          image_url: nextImageUrl,
          image_key: nextImageKey,
          updated_at: new Date().toISOString(),
        },
      });
      return;
    }

    let oldImageToDelete: { url: string; key: string | null } | null = null;

    try {
      const updated = await runLocalTransaction((state) => {
        const idx = state.products.findIndex((p) => p.id === id);
        if (idx === -1) throw new Error('NOT_FOUND');

        const cat = state.categories.find((c) => c.id === categoryId);
        if (!cat) throw new Error('CATEGORY_NOT_FOUND');

        if (state.products.some((p) => p.id !== id && p.sku.toUpperCase() === sku)) {
          throw new Error('DUPLICATE_SKU');
        }

        const existing = state.products[idx];
        if (newUpload) {
          oldImageToDelete = { url: existing.image_url, key: existing.image_key };
        }

        const nextProduct: ProductRecord = {
          ...existing,
          category_id: categoryId,
          sku,
          name,
          description,
          price,
          stock,
          image_url: newUpload ? newUpload.imageUrl : existing.image_url,
          image_key: newUpload ? newUpload.imageKey : existing.image_key,
          updated_at: new Date().toISOString(),
        };

        state.products[idx] = nextProduct;
        return { ...nextProduct, category_name: cat.name };
      });

      if (oldImageToDelete) {
        await deleteProductImage(
          (oldImageToDelete as { url: string; key: string | null }).url,
          (oldImageToDelete as { url: string; key: string | null }).key
        );
      }

      res.json({ product: updated });
    } catch (txErr) {
      if (newUpload) await deleteProductImage(newUpload.imageUrl, newUpload.imageKey);
      if (txErr instanceof Error) {
        if (txErr.message === 'NOT_FOUND') {
          res.status(404).json({ error: 'Produk tidak ditemukan.' });
          return;
        }
        if (txErr.message === 'CATEGORY_NOT_FOUND') {
          res.status(404).json({ error: 'Kategori tidak ditemukan.' });
          return;
        }
        if (txErr.message === 'DUPLICATE_SKU') {
          res.status(409).json({ error: `SKU "${sku}" sudah digunakan produk lain.` });
          return;
        }
      }
      throw txErr;
    }
  } catch (err) {
    console.error('[ProductController] updateProduct error:', err);
    res.status(500).json({ error: 'Gagal memperbarui produk.' });
  }
}

export async function deleteProduct(req: Request, res: Response): Promise<void> {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'ID produk tidak valid.' });
      return;
    }

    if (getDbMode() === 'mysql') {
      const existingRows = await mysqlQuery<ProductRow[]>(
        'SELECT id, image_url, image_key FROM products WHERE id = ? LIMIT 1',
        [id]
      );
      if (existingRows.length === 0) {
        res.status(404).json({ error: 'Produk tidak ditemukan.' });
        return;
      }

      const orderRef = await mysqlQuery<RowDataPacket[]>(
        'SELECT id FROM order_items WHERE product_id = ? LIMIT 1',
        [id]
      );
      if (orderRef.length > 0) {
        res.status(409).json({
          error: 'Produk memiliki riwayat pesanan sehingga tidak dapat dihapus permanen.',
        });
        return;
      }

      await mysqlExecute('DELETE FROM products WHERE id = ?', [id]);
      await deleteProductImage(existingRows[0].image_url, existingRows[0].image_key);
      res.json({ message: 'Produk dan file gambar berhasil dihapus.' });
      return;
    }

    const deletedProduct = await runLocalTransaction((state) => {
      if (state.order_items.some((oi) => oi.product_id === id)) {
        throw new Error('PRODUCT_HAS_ORDERS');
      }
      const idx = state.products.findIndex((p) => p.id === id);
      if (idx === -1) throw new Error('NOT_FOUND');
      const [removed] = state.products.splice(idx, 1);
      return removed;
    });

    await deleteProductImage(deletedProduct.image_url, deletedProduct.image_key);
    res.json({ message: 'Produk dan file gambar berhasil dihapus.' });
  } catch (err) {
    if (err instanceof Error) {
      if (err.message === 'NOT_FOUND') {
        res.status(404).json({ error: 'Produk tidak ditemukan.' });
        return;
      }
      if (err.message === 'PRODUCT_HAS_ORDERS') {
        res.status(409).json({
          error: 'Produk memiliki riwayat pesanan sehingga tidak dapat dihapus permanen.',
        });
        return;
      }
    }
    console.error('[ProductController] deleteProduct error:', err);
    res.status(500).json({ error: 'Gagal menghapus produk.' });
  }
}
