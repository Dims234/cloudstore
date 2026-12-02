import { Response } from 'express';
import { RowDataPacket, ResultSetHeader } from 'mysql2/promise';
import {
  getDbMode,
  mysqlQuery,
  mysqlExecute,
  readLocalState,
  runLocalTransaction,
  withMysqlTransaction,
  OrderRecord,
  OrderItemRecord,
} from '../config/database.ts';
import { AuthenticatedRequest } from '../middlewares/authMiddleware.ts';

interface CheckoutItemInput {
  product_id: number;
  quantity: number;
}

const VALID_STATUSES = new Set(['Pending', 'Diproses', 'Selesai']);
const VALID_PAYMENT_METHODS = new Set(['QRIS', 'Virtual Account', 'COD']);
const VALID_BANKS = new Set(['BCA', 'Mandiri', 'BNI']);

function generateOrderCode(): string {
  const now = new Date();
  const ym = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `CS-${ym}-${rand}`;
}

function generatePaymentReference(
  method: 'QRIS' | 'Virtual Account' | 'COD',
  orderCode: string,
  bank: string
): string {
  if (method === 'COD') {
    return `COD-${orderCode}`;
  }
  if (method === 'Virtual Account') {
    const prefix = bank === 'Mandiri' ? '8902' : bank === 'BNI' ? '8810' : '8801';
    const digits = orderCode.replace(/\D/g, '').slice(-8).padStart(8, '0');
    return `${bank} ${prefix}${digits}`;
  }
  return `QRIS-${orderCode}`;
}

export async function createOrder(req: AuthenticatedRequest, res: Response): Promise<void> {
  try {
    const customerName = String(req.body?.customer_name || req.user?.name || '').trim();
    const customerEmail = String(req.body?.customer_email || req.user?.email || '')
      .trim()
      .toLowerCase();
    const shippingAddress = String(req.body?.shipping_address || '').trim();
    const paymentMethodRaw = String(req.body?.payment_method || 'QRIS').trim();
    const paymentBankRaw = String(req.body?.payment_bank || 'BCA').trim();
    const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];

    if (customerName.length < 2) {
      res.status(400).json({ error: 'Nama penerima wajib diisi (minimal 2 karakter).' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail)) {
      res.status(400).json({ error: 'Email penerima tidak valid.' });
      return;
    }
    if (shippingAddress.length < 8) {
      res.status(400).json({ error: 'Alamat pengiriman lengkap wajib diisi.' });
      return;
    }
    if (!VALID_PAYMENT_METHODS.has(paymentMethodRaw)) {
      res.status(400).json({ error: 'Metode pembayaran tidak valid.' });
      return;
    }
    if (rawItems.length === 0) {
      res.status(400).json({ error: 'Keranjang belanja masih kosong.' });
      return;
    }

    const paymentMethod = paymentMethodRaw as 'QRIS' | 'Virtual Account' | 'COD';
    const paymentBank = VALID_BANKS.has(paymentBankRaw) ? paymentBankRaw : 'BCA';
    const paymentStatus: 'Menunggu Pembayaran' | 'COD' =
      paymentMethod === 'COD' ? 'COD' : 'Menunggu Pembayaran';

    // Aggregate duplicate product IDs cleanly
    const itemMap = new Map<number, number>();
    for (const entry of rawItems) {
      const pid = Number((entry as CheckoutItemInput)?.product_id);
      const qty = Number((entry as CheckoutItemInput)?.quantity);
      if (!Number.isInteger(pid) || pid <= 0 || !Number.isInteger(qty) || qty <= 0) {
        res.status(400).json({ error: 'Format item keranjang tidak valid.' });
        return;
      }
      itemMap.set(pid, (itemMap.get(pid) || 0) + qty);
    }

    const items = Array.from(itemMap.entries()).map(([product_id, quantity]) => ({
      product_id,
      quantity,
    }));

    const orderCode = generateOrderCode();
    const paymentReference = generatePaymentReference(paymentMethod, orderCode, paymentBank);
    const userId = req.user && req.user.id > 0 ? req.user.id : null;

    if (getDbMode() === 'mysql') {
      const createdOrder = await withMysqlTransaction(async (conn) => {
        let totalAmount = 0;
        const resolvedItems: Array<{
          product_id: number;
          product_name: string;
          sku: string;
          quantity: number;
          unit_price: number;
          subtotal: number;
        }> = [];

        for (const item of items) {
          const [rows] = await conn.execute<RowDataPacket[]>(
            'SELECT id, name, sku, price, stock FROM products WHERE id = ? FOR UPDATE',
            [item.product_id]
          );

          if (rows.length === 0) {
            throw new Error(`PRODUCT_NOT_FOUND:${item.product_id}`);
          }

          const product = rows[0];
          const availableStock = Number(product.stock);
          const unitPrice = Number(product.price);

          if (availableStock < item.quantity) {
            throw new Error(
              `INSUFFICIENT_STOCK:${product.name}:tersisa ${availableStock} unit`
            );
          }

          await conn.execute('UPDATE products SET stock = stock - ? WHERE id = ?', [
            item.quantity,
            item.product_id,
          ]);

          const subtotal = unitPrice * item.quantity;
          totalAmount += subtotal;
          resolvedItems.push({
            product_id: item.product_id,
            product_name: String(product.name),
            sku: String(product.sku),
            quantity: item.quantity,
            unit_price: unitPrice,
            subtotal,
          });
        }

        const [orderResult] = await conn.execute<ResultSetHeader>(
          `INSERT INTO orders (order_code, user_id, customer_name, customer_email, shipping_address, total_amount, payment_method, payment_status, payment_reference, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending')`,
          [
            orderCode,
            userId,
            customerName,
            customerEmail,
            shippingAddress,
            totalAmount,
            paymentMethod,
            paymentStatus,
            paymentReference,
          ]
        );

        const orderId = orderResult.insertId;

        for (const ri of resolvedItems) {
          await conn.execute(
            `INSERT INTO order_items (order_id, product_id, product_name, sku, quantity, unit_price, subtotal)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [
              orderId,
              ri.product_id,
              ri.product_name,
              ri.sku,
              ri.quantity,
              ri.unit_price,
              ri.subtotal,
            ]
          );
        }

        return {
          id: orderId,
          order_code: orderCode,
          user_id: userId,
          customer_name: customerName,
          customer_email: customerEmail,
          shipping_address: shippingAddress,
          total_amount: totalAmount,
          payment_method: paymentMethod,
          payment_status: paymentStatus,
          payment_reference: paymentReference,
          status: 'Pending' as const,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          items: resolvedItems,
        };
      });

      res.status(201).json({ order: createdOrder });
      return;
    }

    // Atomic local transaction
    const createdOrder = await runLocalTransaction((state) => {
      let totalAmount = 0;
      const resolvedItems: OrderItemRecord[] = [];
      const productUpdates: Array<{ index: number; newStock: number }> = [];

      for (const item of items) {
        const pIdx = state.products.findIndex((p) => p.id === item.product_id);
        if (pIdx === -1) {
          throw new Error(`PRODUCT_NOT_FOUND:${item.product_id}`);
        }
        const product = state.products[pIdx];
        if (product.stock < item.quantity) {
          throw new Error(
            `INSUFFICIENT_STOCK:${product.name}:tersisa ${product.stock} unit`
          );
        }
        productUpdates.push({ index: pIdx, newStock: product.stock - item.quantity });

        const subtotal = product.price * item.quantity;
        totalAmount += subtotal;
        state.counters.order_items += 1;
        resolvedItems.push({
          id: state.counters.order_items,
          order_id: state.counters.orders + 1,
          product_id: product.id,
          product_name: product.name,
          sku: product.sku,
          quantity: item.quantity,
          unit_price: product.price,
          subtotal,
        });
      }

      const now = new Date().toISOString();
      for (const upd of productUpdates) {
        state.products[upd.index].stock = upd.newStock;
        state.products[upd.index].updated_at = now;
      }

      state.counters.orders += 1;
      const newOrder: OrderRecord = {
        id: state.counters.orders,
        order_code: orderCode,
        user_id: userId,
        customer_name: customerName,
        customer_email: customerEmail,
        shipping_address: shippingAddress,
        total_amount: totalAmount,
        payment_method: paymentMethod,
        payment_status: paymentStatus,
        payment_reference: paymentReference,
        status: 'Pending',
        created_at: now,
        updated_at: now,
      };
      state.orders.push(newOrder);
      state.order_items.push(...resolvedItems);

      return { ...newOrder, items: resolvedItems };
    });

    res.status(201).json({ order: createdOrder });
  } catch (err) {
    if (err instanceof Error) {
      if (err.message.startsWith('PRODUCT_NOT_FOUND:')) {
        res.status(404).json({ error: 'Salah satu produk di keranjang tidak ditemukan.' });
        return;
      }
      if (err.message.startsWith('INSUFFICIENT_STOCK:')) {
        const [, prodName, detail] = err.message.split(':');
        res.status(409).json({
          error: `Stok "${prodName}" tidak mencukupi (${detail}).`,
        });
        return;
      }
    }
    console.error('[OrderController] createOrder error:', err);
    res.status(500).json({ error: 'Gagal memproses transaksi checkout.' });
  }
}

export async function confirmOrderPayment(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  try {
    const id = Number(req.params.id);
    const orderCode = String(req.body?.order_code || '').trim();

    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'ID pesanan tidak valid.' });
      return;
    }

    if (getDbMode() === 'mysql') {
      const rows = await mysqlQuery<RowDataPacket[]>(
        'SELECT * FROM orders WHERE id = ? LIMIT 1',
        [id]
      );
      if (rows.length === 0) {
        res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
        return;
      }

      const order = rows[0];
      const isAuthorized =
        req.user?.role === 'admin' ||
        (req.user &&
          (order.user_id === req.user.id || order.customer_email === req.user.email)) ||
        (orderCode && order.order_code === orderCode);

      if (!isAuthorized) {
        res.status(403).json({ error: 'Kode verifikasi pesanan tidak sesuai.' });
        return;
      }

      if (order.payment_status === 'Lunas') {
        res.json({
          order: { ...order, total_amount: Number(order.total_amount) },
        });
        return;
      }

      const nextStatus = order.status === 'Pending' ? 'Diproses' : order.status;
      await mysqlExecute(
        "UPDATE orders SET payment_status = 'Lunas', status = ?, updated_at = NOW() WHERE id = ?",
        [nextStatus, id]
      );

      res.json({
        order: {
          ...order,
          total_amount: Number(order.total_amount),
          payment_status: 'Lunas',
          status: nextStatus,
          updated_at: new Date().toISOString(),
        },
      });
      return;
    }

    const updatedOrder = await runLocalTransaction((state) => {
      const idx = state.orders.findIndex((o) => o.id === id);
      if (idx === -1) throw new Error('NOT_FOUND');

      const order = state.orders[idx];
      const isAuthorized =
        req.user?.role === 'admin' ||
        (req.user &&
          (order.user_id === req.user.id || order.customer_email === req.user.email)) ||
        (orderCode && order.order_code === orderCode);

      if (!isAuthorized) {
        throw new Error('UNAUTHORIZED_ORDER');
      }

      const nextStatus = order.status === 'Pending' ? 'Diproses' : order.status;
      state.orders[idx] = {
        ...order,
        payment_status: 'Lunas',
        status: nextStatus,
        updated_at: new Date().toISOString(),
      };
      return state.orders[idx];
    });

    res.json({ order: updatedOrder });
  } catch (err) {
    if (err instanceof Error) {
      if (err.message === 'NOT_FOUND') {
        res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
        return;
      }
      if (err.message === 'UNAUTHORIZED_ORDER') {
        res.status(403).json({ error: 'Kode verifikasi pesanan tidak sesuai.' });
        return;
      }
    }
    console.error('[OrderController] confirmOrderPayment error:', err);
    res.status(500).json({ error: 'Gagal memverifikasi pembayaran.' });
  }
}

export async function listOrders(req: AuthenticatedRequest, res: Response): Promise<void> {
  try {
    if (!req.user) {
      res.status(401).json({ error: 'Autentikasi diperlukan.' });
      return;
    }

    const isAdmin = req.user.role === 'admin';

    if (getDbMode() === 'mysql') {
      const orders = isAdmin
        ? await mysqlQuery<RowDataPacket[]>(
            'SELECT * FROM orders ORDER BY created_at DESC, id DESC'
          )
        : await mysqlQuery<RowDataPacket[]>(
            'SELECT * FROM orders WHERE user_id = ? OR customer_email = ? ORDER BY created_at DESC, id DESC',
            [req.user.id, req.user.email]
          );

      if (orders.length === 0) {
        res.json({ orders: [] });
        return;
      }

      const orderIds = orders.map((o) => Number(o.id));
      const placeholders = orderIds.map(() => '?').join(',');
      const items = await mysqlQuery<RowDataPacket[]>(
        `SELECT * FROM order_items WHERE order_id IN (${placeholders})`,
        orderIds
      );

      const itemsByOrder = new Map<number, RowDataPacket[]>();
      for (const item of items) {
        const oid = Number(item.order_id);
        const arr = itemsByOrder.get(oid) || [];
        arr.push(item);
        itemsByOrder.set(oid, arr);
      }

      res.json({
        orders: orders.map((o) => ({
          ...o,
          total_amount: Number(o.total_amount),
          items: (itemsByOrder.get(Number(o.id)) || []).map((it) => ({
            ...it,
            unit_price: Number(it.unit_price),
            subtotal: Number(it.subtotal),
          })),
        })),
      });
      return;
    }

    const state = readLocalState();
    const filteredOrders = isAdmin
      ? [...state.orders]
      : state.orders.filter(
          (o) => o.user_id === req.user?.id || o.customer_email === req.user?.email
        );

    filteredOrders.sort((a, b) => b.id - a.id);

    const enriched = filteredOrders.map((o) => ({
      ...o,
      items: state.order_items.filter((oi) => oi.order_id === o.id),
    }));

    res.json({ orders: enriched });
  } catch (err) {
    console.error('[OrderController] listOrders error:', err);
    res.status(500).json({ error: 'Gagal memuat daftar pesanan.' });
  }
}

export async function updateOrderStatus(req: AuthenticatedRequest, res: Response): Promise<void> {
  try {
    const id = Number(req.params.id);
    const status = String(req.body?.status || '').trim() as 'Pending' | 'Diproses' | 'Selesai';

    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'ID pesanan tidak valid.' });
      return;
    }
    if (!VALID_STATUSES.has(status)) {
      res.status(400).json({ error: 'Status pesanan harus Pending, Diproses, atau Selesai.' });
      return;
    }

    if (getDbMode() === 'mysql') {
      const result = await mysqlExecute(
        'UPDATE orders SET status = ?, updated_at = NOW() WHERE id = ?',
        [status, id]
      );
      if (result.affectedRows === 0) {
        res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
        return;
      }
      res.json({ message: 'Status pesanan berhasil diperbarui.', status });
      return;
    }

    const updated = await runLocalTransaction((state) => {
      const idx = state.orders.findIndex((o) => o.id === id);
      if (idx === -1) throw new Error('NOT_FOUND');
      state.orders[idx] = {
        ...state.orders[idx],
        status,
        updated_at: new Date().toISOString(),
      };
      return state.orders[idx];
    });

    res.json({ message: 'Status pesanan berhasil diperbarui.', order: updated });
  } catch (err) {
    if (err instanceof Error && err.message === 'NOT_FOUND') {
      res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
      return;
    }
    console.error('[OrderController] updateOrderStatus error:', err);
    res.status(500).json({ error: 'Gagal memperbarui status pesanan.' });
  }
}
