import { Request, Response } from 'express';
import { RowDataPacket } from 'mysql2/promise';
import {
  getDbMode,
  mysqlQuery,
  mysqlExecute,
  readLocalState,
  runLocalTransaction,
  CategoryRecord,
} from '../config/database.ts';

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

interface CategoryWithCountRow extends RowDataPacket {
  id: number;
  name: string;
  slug: string;
  description: string;
  created_at: string;
  product_count: number;
  total_stock: number;
}

export async function listCategories(_req: Request, res: Response): Promise<void> {
  try {
    if (getDbMode() === 'mysql') {
      const rows = await mysqlQuery<CategoryWithCountRow[]>(`
        SELECT
          c.id,
          c.name,
          c.slug,
          c.description,
          c.created_at,
          COUNT(p.id) AS product_count,
          COALESCE(SUM(p.stock), 0) AS total_stock
        FROM categories c
        LEFT JOIN products p ON p.category_id = c.id
        GROUP BY c.id
        ORDER BY c.name ASC
      `);
      res.json({
        categories: rows.map((r) => ({
          ...r,
          product_count: Number(r.product_count),
          total_stock: Number(r.total_stock),
        })),
      });
      return;
    }

    const state = readLocalState();
    const categories = state.categories
      .map((c) => {
        const catProducts = state.products.filter((p) => p.category_id === c.id);
        return {
          ...c,
          product_count: catProducts.length,
          total_stock: catProducts.reduce((sum, p) => sum + p.stock, 0),
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name));

    res.json({ categories });
  } catch (err) {
    console.error('[CategoryController] listCategories error:', err);
    res.status(500).json({ error: 'Gagal memuat daftar kategori.' });
  }
}

export async function createCategory(req: Request, res: Response): Promise<void> {
  try {
    const name = String(req.body?.name || '').trim();
    const description = String(req.body?.description || '').trim();

    if (name.length < 2) {
      res.status(400).json({ error: 'Nama kategori minimal 2 karakter.' });
      return;
    }

    const slug = slugify(name);

    if (getDbMode() === 'mysql') {
      const existing = await mysqlQuery<RowDataPacket[]>(
        'SELECT id FROM categories WHERE slug = ? OR name = ? LIMIT 1',
        [slug, name]
      );
      if (existing.length > 0) {
        res.status(409).json({ error: 'Kategori sudah tersedia.' });
        return;
      }

      const result = await mysqlExecute(
        'INSERT INTO categories (name, slug, description) VALUES (?, ?, ?)',
        [name, slug, description]
      );
      res.status(201).json({
        category: {
          id: result.insertId,
          name,
          slug,
          description,
          created_at: new Date().toISOString(),
          product_count: 0,
          total_stock: 0,
        },
      });
      return;
    }

    const category = await runLocalTransaction((state) => {
      if (
        state.categories.some(
          (c) => c.slug === slug || c.name.toLowerCase() === name.toLowerCase()
        )
      ) {
        throw new Error('DUPLICATE_CATEGORY');
      }
      state.counters.categories += 1;
      const newCategory: CategoryRecord = {
        id: state.counters.categories,
        name,
        slug,
        description,
        created_at: new Date().toISOString(),
      };
      state.categories.push(newCategory);
      return { ...newCategory, product_count: 0, total_stock: 0 };
    });

    res.status(201).json({ category });
  } catch (err) {
    if (err instanceof Error && err.message === 'DUPLICATE_CATEGORY') {
      res.status(409).json({ error: 'Kategori sudah tersedia.' });
      return;
    }
    console.error('[CategoryController] createCategory error:', err);
    res.status(500).json({ error: 'Gagal menambahkan kategori.' });
  }
}

export async function updateCategory(req: Request, res: Response): Promise<void> {
  try {
    const id = Number(req.params.id);
    const name = String(req.body?.name || '').trim();
    const description = String(req.body?.description || '').trim();

    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'ID kategori tidak valid.' });
      return;
    }
    if (name.length < 2) {
      res.status(400).json({ error: 'Nama kategori minimal 2 karakter.' });
      return;
    }

    const slug = slugify(name);

    if (getDbMode() === 'mysql') {
      const existing = await mysqlQuery<RowDataPacket[]>(
        'SELECT id FROM categories WHERE id = ? LIMIT 1',
        [id]
      );
      if (existing.length === 0) {
        res.status(404).json({ error: 'Kategori tidak ditemukan.' });
        return;
      }

      const conflict = await mysqlQuery<RowDataPacket[]>(
        'SELECT id FROM categories WHERE (slug = ? OR name = ?) AND id != ? LIMIT 1',
        [slug, name, id]
      );
      if (conflict.length > 0) {
        res.status(409).json({ error: 'Nama kategori sudah digunakan.' });
        return;
      }

      await mysqlExecute(
        'UPDATE categories SET name = ?, slug = ?, description = ? WHERE id = ?',
        [name, slug, description, id]
      );
      res.json({ category: { id, name, slug, description } });
      return;
    }

    const updated = await runLocalTransaction((state) => {
      const idx = state.categories.findIndex((c) => c.id === id);
      if (idx === -1) throw new Error('NOT_FOUND');

      if (
        state.categories.some(
          (c) =>
            c.id !== id &&
            (c.slug === slug || c.name.toLowerCase() === name.toLowerCase())
        )
      ) {
        throw new Error('DUPLICATE_CATEGORY');
      }

      state.categories[idx] = {
        ...state.categories[idx],
        name,
        slug,
        description,
      };
      return state.categories[idx];
    });

    res.json({ category: updated });
  } catch (err) {
    if (err instanceof Error) {
      if (err.message === 'NOT_FOUND') {
        res.status(404).json({ error: 'Kategori tidak ditemukan.' });
        return;
      }
      if (err.message === 'DUPLICATE_CATEGORY') {
        res.status(409).json({ error: 'Nama kategori sudah digunakan.' });
        return;
      }
    }
    console.error('[CategoryController] updateCategory error:', err);
    res.status(500).json({ error: 'Gagal memperbarui kategori.' });
  }
}

export async function deleteCategory(req: Request, res: Response): Promise<void> {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'ID kategori tidak valid.' });
      return;
    }

    if (getDbMode() === 'mysql') {
      const used = await mysqlQuery<RowDataPacket[]>(
        'SELECT id FROM products WHERE category_id = ? LIMIT 1',
        [id]
      );
      if (used.length > 0) {
        res.status(409).json({
          error: 'Kategori masih digunakan oleh produk. Pindahkan atau hapus produk terkait terlebih dahulu.',
        });
        return;
      }

      const result = await mysqlExecute('DELETE FROM categories WHERE id = ?', [id]);
      if (result.affectedRows === 0) {
        res.status(404).json({ error: 'Kategori tidak ditemukan.' });
        return;
      }
      res.json({ message: 'Kategori berhasil dihapus.' });
      return;
    }

    await runLocalTransaction((state) => {
      if (state.products.some((p) => p.category_id === id)) {
        throw new Error('CATEGORY_IN_USE');
      }
      const idx = state.categories.findIndex((c) => c.id === id);
      if (idx === -1) throw new Error('NOT_FOUND');
      state.categories.splice(idx, 1);
    });

    res.json({ message: 'Kategori berhasil dihapus.' });
  } catch (err) {
    if (err instanceof Error) {
      if (err.message === 'CATEGORY_IN_USE') {
        res.status(409).json({
          error: 'Kategori masih digunakan oleh produk. Pindahkan atau hapus produk terkait terlebih dahulu.',
        });
        return;
      }
      if (err.message === 'NOT_FOUND') {
        res.status(404).json({ error: 'Kategori tidak ditemukan.' });
        return;
      }
    }
    console.error('[CategoryController] deleteCategory error:', err);
    res.status(500).json({ error: 'Gagal menghapus kategori.' });
  }
}
