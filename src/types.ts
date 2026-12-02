export interface User {
  id: number;
  name: string;
  email: string;
  role: 'admin' | 'customer';
}

export interface Category {
  id: number;
  name: string;
  slug: string;
  description: string;
  created_at?: string;
  product_count?: number;
  total_stock?: number;
}

export interface Product {
  id: number;
  category_id: number;
  category_name?: string;
  sku: string;
  name: string;
  description: string;
  price: number;
  stock: number;
  image_url: string;
  image_key?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface PaginationInfo {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface CartItem {
  product: Product;
  quantity: number;
}

export interface OrderItem {
  id?: number;
  order_id?: number;
  product_id: number;
  product_name: string;
  sku: string;
  quantity: number;
  unit_price: number;
  subtotal: number;
}

export interface Order {
  id: number;
  order_code: string;
  user_id: number | null;
  customer_name: string;
  customer_email: string;
  shipping_address: string;
  total_amount: number;
  payment_method: 'QRIS' | 'Virtual Account' | 'COD';
  payment_status: 'Menunggu Pembayaran' | 'Lunas' | 'COD';
  payment_reference: string | null;
  status: 'Pending' | 'Diproses' | 'Selesai';
  created_at: string;
  updated_at: string;
  items?: OrderItem[];
}

export interface AnalyticsData {
  kpis: {
    totalProducts: number;
    totalStock: number;
    lowStockCount: number;
    totalRevenue: number;
    totalOrders: number;
  };
  categoryDistribution: Array<{
    id: number;
    categoryName: string;
    productCount: number;
    totalStock: number;
    inventoryValue: number;
  }>;
  lowStockProducts: Array<{
    id: number;
    sku: string;
    name: string;
    stock: number;
    price: number;
    category_name: string;
  }>;
  architecture: {
    dbMode: 'mysql' | 'local-store';
    storageDriver: 'local' | 's3';
  };
}

export function formatRupiah(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
}
