import { AnalyticsData, Category, Order, PaginationInfo, Product, User } from '../types';

async function request<T>(
  url: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(url, {
    ...options,
    headers,
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Request failed (${response.status})`);
  }
  return data as T;
}

export const api = {
  getAdminStatus: () =>
    request<{ claimed: boolean; envConfigured: boolean }>('/api/auth/admin-status'),

  claimAdmin: (payload: { name: string; email: string; password: string }) =>
    request<{ user: User; token: string }>('/api/auth/claim-admin', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  register: (payload: { name: string; email: string; password: string }) =>
    request<{ user: User; token: string }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  login: (payload: { email: string; password: string }) =>
    request<{ user: User; token: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getCategories: () => request<{ categories: Category[] }>('/api/categories'),

  createCategory: (payload: { name: string; description: string }, token: string) =>
    request<{ category: Category }>(
      '/api/categories',
      { method: 'POST', body: JSON.stringify(payload) },
      token
    ),

  updateCategory: (
    id: number,
    payload: { name: string; description: string },
    token: string
  ) =>
    request<{ category: Category }>(
      `/api/categories/${id}`,
      { method: 'PUT', body: JSON.stringify(payload) },
      token
    ),

  deleteCategory: (id: number, token: string) =>
    request<{ message: string }>(`/api/categories/${id}`, { method: 'DELETE' }, token),

  getProducts: (params: {
    search?: string;
    category_id?: number | null;
    stock?: string;
    page?: number;
    limit?: number;
  }) => {
    const query = new URLSearchParams();
    if (params.search) query.set('search', params.search);
    if (params.category_id) query.set('category_id', String(params.category_id));
    if (params.stock && params.stock !== 'all') query.set('stock', params.stock);
    if (params.page) query.set('page', String(params.page));
    if (params.limit) query.set('limit', String(params.limit));
    return request<{ products: Product[]; pagination: PaginationInfo }>(
      `/api/products?${query.toString()}`
    );
  },

  createProduct: (formData: FormData, token: string) =>
    request<{ product: Product }>(
      '/api/products',
      { method: 'POST', body: formData },
      token
    ),

  updateProduct: (id: number, formData: FormData, token: string) =>
    request<{ product: Product }>(
      `/api/products/${id}`,
      { method: 'PUT', body: formData },
      token
    ),

  deleteProduct: (id: number, token: string) =>
    request<{ message: string }>(`/api/products/${id}`, { method: 'DELETE' }, token),

  createOrder: (
    payload: {
      customer_name: string;
      customer_email: string;
      shipping_address: string;
      payment_method: 'QRIS' | 'Virtual Account' | 'COD';
      payment_bank?: 'BCA' | 'Mandiri' | 'BNI';
      items: Array<{ product_id: number; quantity: number }>;
    },
    token?: string | null
  ) =>
    request<{ order: Order }>(
      '/api/orders',
      { method: 'POST', body: JSON.stringify(payload) },
      token
    ),

  confirmPayment: (
    orderId: number,
    orderCode: string,
    token?: string | null
  ) =>
    request<{ order: Order }>(
      `/api/orders/${orderId}/pay`,
      { method: 'POST', body: JSON.stringify({ order_code: orderCode }) },
      token
    ),

  getOrders: (token: string) =>
    request<{ orders: Order[] }>('/api/orders', {}, token),

  updateOrderStatus: (
    id: number,
    status: 'Pending' | 'Diproses' | 'Selesai',
    token: string
  ) =>
    request<{ message: string }>(
      `/api/orders/${id}/status`,
      { method: 'PATCH', body: JSON.stringify({ status }) },
      token
    ),

  getAnalytics: (token: string) =>
    request<AnalyticsData>('/api/analytics', {}, token),
};
