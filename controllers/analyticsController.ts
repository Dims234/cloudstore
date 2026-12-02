import { Request, Response } from 'express';
import { RowDataPacket } from 'mysql2/promise';
import { getDbMode, mysqlQuery, readLocalState } from '../config/database.ts';
import { getStorageDriver } from '../services/storageService.ts';

export async function getDashboardAnalytics(_req: Request, res: Response): Promise<void> {
  try {
    if (getDbMode() === 'mysql') {
      const [kpiRows] = await mysqlQuery<RowDataPacket[]>(`
        SELECT
          COUNT(*) AS total_products,
          COALESCE(SUM(stock), 0) AS total_stock,
          SUM(CASE WHEN stock < 5 THEN 1 ELSE 0 END) AS low_stock_count
        FROM products
      `);

      const [revRows] = await mysqlQuery<RowDataPacket[]>(
        'SELECT COALESCE(SUM(total_amount), 0) AS total_revenue, COUNT(*) AS total_orders FROM orders'
      );

      const categoryDistribution = await mysqlQuery<RowDataPacket[]>(`
        SELECT
          c.id,
          c.name AS category_name,
          COUNT(p.id) AS product_count,
          COALESCE(SUM(p.stock), 0) AS total_stock,
          COALESCE(SUM(p.price * p.stock), 0) AS inventory_value
        FROM categories c
        LEFT JOIN products p ON p.category_id = c.id
        GROUP BY c.id
        ORDER BY total_stock DESC
      `);

      const lowStockProducts = await mysqlQuery<RowDataPacket[]>(`
        SELECT p.id, p.sku, p.name, p.stock, p.price, c.name AS category_name
        FROM products p
        INNER JOIN categories c ON c.id = p.category_id
        WHERE p.stock < 5
        ORDER BY p.stock ASC
      `);

      res.json({
        kpis: {
          totalProducts: Number(kpiRows?.total_products || 0),
          totalStock: Number(kpiRows?.total_stock || 0),
          lowStockCount: Number(kpiRows?.low_stock_count || 0),
          totalRevenue: Number(revRows?.total_revenue || 0),
          totalOrders: Number(revRows?.total_orders || 0),
        },
        categoryDistribution: categoryDistribution.map((row) => ({
          id: Number(row.id),
          categoryName: String(row.category_name),
          productCount: Number(row.product_count),
          totalStock: Number(row.total_stock),
          inventoryValue: Number(row.inventory_value),
        })),
        lowStockProducts: lowStockProducts.map((p) => ({
          ...p,
          stock: Number(p.stock),
          price: Number(p.price),
        })),
        architecture: {
          dbMode: 'mysql',
          storageDriver: getStorageDriver(),
        },
      });
      return;
    }

    const state = readLocalState();
    const totalProducts = state.products.length;
    const totalStock = state.products.reduce((sum, p) => sum + p.stock, 0);
    const lowStockList = state.products.filter((p) => p.stock < 5);
    const totalRevenue = state.orders.reduce((sum, o) => sum + o.total_amount, 0);
    const categoryMap = new Map(state.categories.map((c) => [c.id, c.name]));

    const categoryDistribution = state.categories
      .map((c) => {
        const items = state.products.filter((p) => p.category_id === c.id);
        return {
          id: c.id,
          categoryName: c.name,
          productCount: items.length,
          totalStock: items.reduce((s, p) => s + p.stock, 0),
          inventoryValue: items.reduce((s, p) => s + p.price * p.stock, 0),
        };
      })
      .sort((a, b) => b.totalStock - a.totalStock);

    const lowStockProducts = lowStockList
      .map((p) => ({
        id: p.id,
        sku: p.sku,
        name: p.name,
        stock: p.stock,
        price: p.price,
        category_name: categoryMap.get(p.category_id) || 'Uncategorized',
      }))
      .sort((a, b) => a.stock - b.stock);

    res.json({
      kpis: {
        totalProducts,
        totalStock,
        lowStockCount: lowStockList.length,
        totalRevenue,
        totalOrders: state.orders.length,
      },
      categoryDistribution,
      lowStockProducts,
      architecture: {
        dbMode: 'local-store',
        storageDriver: getStorageDriver(),
      },
    });
  } catch (err) {
    console.error('[AnalyticsController] getDashboardAnalytics error:', err);
    res.status(500).json({ error: 'Gagal memuat data analitik.' });
  }
}
