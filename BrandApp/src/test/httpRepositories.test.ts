/**
 * The HTTP repositories (DATA_SOURCE=api) speak the contract in docs/api/openapi.yaml and turn
 * server `{ code }` errors into the SAME domain errors the local repositories throw, so screens and
 * messages don't change when the data source does.
 */
import { createHttpClient } from '@/core/network/httpClient';
import { createHttpAuthRepository } from '@/features/auth/data/httpAuthRepository';
import { AuthError } from '@/features/auth/model/errors';
import { createHttpCatalogRepository } from '@/features/catalog/data/httpCatalogRepository';
import { createHttpRecentlyViewedRepository } from '@/features/catalog/data/httpRecentlyViewedRepository';
import { createHttpWishlistRepository } from '@/features/wishlist/data/httpWishlistRepository';
import {
  createHttpAddressRepository,
  createHttpCartRepository,
  createHttpOrderRepository,
} from '@/features/orders/data/httpOrdersRepositories';
import { OrderError } from '@/features/orders/model/errors';
import { createHttpSellerRepository } from '@/features/seller/data/httpSellerRepository';
import { SellerError } from '@/features/seller/model/errors';
import { mockFetch } from '@/test/mockFetch';

const api = createHttpClient({
  name: 'test',
  baseUrl: 'http://api.test',
  timeoutMs: 1000,
  authenticated: true,
});
const user = {
  id: 'usr_1',
  phone: '+919000000001',
  displayName: 'Asha',
  permissions: ['cart:use'],
  seller: null,
};

describe('http repositories', () => {
  it('auth: server codes become AuthErrors; refresh is public (no bearer)', async () => {
    const fetchMock = mockFetch([
      { method: 'POST', url: '/v1/auth/otp/verify', status: 400, body: { code: 'otp_invalid' } },
      {
        method: 'POST',
        url: '/v1/auth/refresh',
        status: 200,
        body: { user, tokens: { accessToken: 'a', refreshToken: 'r2' } },
      },
      {
        method: 'POST',
        url: '/v1/auth/otp',
        status: 429,
        body: { code: 'otp_rate_limited', retryAfterSeconds: 20 },
      },
    ]);
    const auth = createHttpAuthRepository(api);
    await expect(auth.verifyOtp({ challengeId: 'c', code: '000000' })).rejects.toEqual(
      new AuthError('otp_invalid'),
    );
    await expect(auth.requestOtp({ phone: '+919000000001' })).rejects.toMatchObject({
      code: 'otp_rate_limited',
    });
    await expect(auth.resumeSession('r1')).resolves.toMatchObject({
      tokens: { refreshToken: 'r2' },
    });
    const refreshCall = fetchMock.mock.calls.find(([url]) => String(url).includes('/refresh'))!;
    expect(JSON.parse(String(refreshCall[1].body))).toEqual({ refreshToken: 'r1' });
    expect((refreshCall[1].headers as Record<string, string>).Authorization).toBeUndefined();
  });

  it('auth: a 401 on refresh is session_invalid (restore signs out); network errors are not', async () => {
    mockFetch([
      { method: 'POST', url: '/v1/auth/refresh', status: 401, body: { code: 'session_invalid' } },
    ]);
    await expect(createHttpAuthRepository(api).resumeSession('old')).rejects.toMatchObject({
      code: 'session_invalid',
    });
    mockFetch([]); // no route → network failure
    const error = await createHttpAuthRepository(api)
      .resumeSession('old')
      .catch(e => e);
    expect(error).not.toBeInstanceOf(AuthError);
    expect(error.kind).toBe('network');
  });

  it('catalog: filters go out as comma lists; hidden product → null', async () => {
    const fetchMock = mockFetch([
      { url: '/v1/products?', body: { items: [], nextCursor: 'abc' } },
      { url: '/v1/products/prd_x', status: 404, body: { code: 'not_found' } },
    ]);
    const catalog = createHttpCatalogRepository(api);
    const page = await catalog.listProducts({
      limit: 10,
      sizes: ['M', 'L'],
      brands: ['sel_001'],
      sort: 'price_asc',
      search: '  kurta ',
    });
    expect(page.nextCursor).toBe('abc');
    const url = String(fetchMock.mock.calls[0]![0]);
    expect(url).toContain('sizes=M%2CL');
    expect(url).toContain('brands=sel_001');
    expect(url).toContain('search=kurta');
    expect(url).not.toContain('colours');
    await expect(catalog.getProduct('prd_x')).resolves.toBeNull();
    await expect(catalog.getSummaries([])).resolves.toEqual([]);
  });

  it('catalog v2: rating/stock filters, counted facets within a search, suggestions', async () => {
    const facets = {
      sizes: [{ value: 'M', count: 12 }],
      colours: [{ value: 'Black', count: 3 }],
      brands: [{ id: 'sel_001', name: 'Indigo Threads', count: 5 }],
      priceRange: { minMinor: 99900, maxMinor: 499900 },
      ratings: [{ minRating: 4, count: 7 }],
      inStockCount: 20,
    };
    const suggestions = {
      products: [{ id: 'prd_1', title: 'Kurta', thumbnailUrl: null }],
      categories: [{ id: 'cat_kurtas', name: 'Kurtas' }],
      brands: [],
      didYouMean: 'kurta',
    };
    const fetchMock = mockFetch([
      { url: '/v1/products?', body: { items: [] } },
      { url: '/v1/catalog/facets', body: facets },
      { url: '/v1/search/suggest', body: suggestions },
    ]);
    const catalog = createHttpCatalogRepository(api);
    await catalog.listProducts({ limit: 10, minRating: 4, inStock: true, sort: 'popular' });
    const listUrl = String(fetchMock.mock.calls[0]![0]);
    expect(listUrl).toContain('minRating=4');
    expect(listUrl).toContain('inStock=true');
    expect(listUrl).toContain('sort=popular');
    await catalog.listProducts({ limit: 10, inStock: false });
    expect(String(fetchMock.mock.calls[1]![0])).not.toContain('inStock');

    await expect(
      catalog.listFacets({ categoryId: 'cat_jeans', search: ' kurta ' }),
    ).resolves.toEqual(facets);
    const facetUrl = String(fetchMock.mock.calls[2]![0]);
    expect(facetUrl).toContain('categoryId=cat_jeans');
    expect(facetUrl).toContain('search=kurta');

    await expect(catalog.suggest(' kurat ')).resolves.toEqual(suggestions);
    expect(String(fetchMock.mock.calls[3]![0])).toContain('/v1/search/suggest?q=kurat');
  });

  it('catalog v2: rejects facets without counts (the contract changed)', async () => {
    mockFetch([
      {
        url: '/v1/catalog/facets',
        body: { sizes: ['M'], colours: [], brands: [], priceRange: null },
      },
    ]);
    await expect(createHttpCatalogRepository(api).listFacets()).rejects.toBeDefined();
  });

  it('recently viewed: lists ids; records newest first (de-duplicated, max 20)', async () => {
    const fetchMock = mockFetch([
      { method: 'GET', url: '/v1/me/recently-viewed', body: ['prd_2', 'prd_1'] },
      { method: 'POST', url: '/v1/me/recently-viewed', status: 204 },
    ]);
    const repo = createHttpRecentlyViewedRepository(api);
    await expect(repo.list()).resolves.toEqual(['prd_2', 'prd_1']);
    await repo.record(['prd_3', 'prd_3', 'prd_2']);
    const post = fetchMock.mock.calls[1]!;
    expect(JSON.parse(String((post[1] as RequestInit).body))).toEqual({
      productIds: ['prd_3', 'prd_2'],
    });
    await repo.record([]);
    expect(fetchMock).toHaveBeenCalledTimes(2); // nothing to send
  });

  it('orders: idempotency key header + expected total; out_of_stock keeps the variant ids', async () => {
    const fetchMock = mockFetch([
      {
        method: 'POST',
        url: '/v1/orders',
        status: 409,
        body: { code: 'out_of_stock', variantIds: ['var_1'] },
      },
      { method: 'PUT', url: '/v1/cart/items/var_1', status: 409, body: { code: 'price_changed' } },
    ]);
    const error = await createHttpOrderRepository(api)
      .placeOrder({ addressId: 'adr_1', idempotencyKey: 'key-123456', expectedTotalMinor: 9900 })
      .catch(e => e);
    expect(error).toBeInstanceOf(OrderError);
    expect(error).toMatchObject({ code: 'out_of_stock', variantIds: ['var_1'] });
    const [, init] = fetchMock.mock.calls[0]!;
    expect((init.headers as Record<string, string>)['Idempotency-Key']).toBe('key-123456');
    expect(JSON.parse(String(init.body))).toEqual({ addressId: 'adr_1', expectedTotalMinor: 9900 });
    await expect(createHttpCartRepository(api).setQuantity('var_1', 2)).rejects.toMatchObject({
      code: 'price_changed',
    });
  });

  it('orders: responses are validated (a wrong currency is a contract error, not data)', async () => {
    mockFetch([
      {
        url: '/v1/cart',
        body: {
          lines: [],
          totals: {
            itemCount: 0,
            subtotalMinor: 0,
            shippingMinor: 0,
            totalMinor: 0,
            freeShippingRemainingMinor: 0,
          },
          currency: 'USD',
        },
      },
    ]);
    await expect(createHttpCartRepository(api).getCart()).rejects.toMatchObject({
      kind: 'contract',
    });
  });

  it('seller: form rules run before the request; stock conflicts and other sellers map to domain errors', async () => {
    const fetchMock = mockFetch([
      {
        method: 'PUT',
        url: '/v1/seller/products/prd_1',
        status: 409,
        body: { code: 'stock_changed' },
      },
      { url: '/v1/seller/products/prd_2', status: 404, body: { code: 'not_found' } },
      { url: '/v1/seller/dashboard', status: 403, body: { code: 'not_allowed' } },
    ]);
    const seller = createHttpSellerRepository(api);
    const draft = {
      title: 'Ok Kurta',
      description: '',
      categoryId: 'cat_kurtas',
      price: '1299',
      variants: [{ size: 'M', colour: 'Black', stock: 4 }],
      images: [],
    };

    const invalid = await seller.saveProduct({ ...draft, title: 'x' }, 'draft').catch(e => e);
    expect(invalid).toBeInstanceOf(SellerError);
    expect(invalid.errors.title).toBe('sellerProduct.errors.title');
    expect(fetchMock).not.toHaveBeenCalled();

    await expect(
      seller.saveProduct(draft, 'draft', 'prd_1', { 'M|Black': 5 }),
    ).rejects.toMatchObject({ code: 'stock_changed' });
    expect(JSON.parse(String(fetchMock.mock.calls[0]![1].body))).toMatchObject({
      priceMinor: 129900,
      status: 'draft',
      expectedStock: { 'M|Black': 5 },
    });
    await expect(seller.getProduct('prd_2')).resolves.toBeNull();
    await expect(seller.getDashboard()).rejects.toEqual(new AuthError('not_allowed'));
  });

  it('every other operation hits its contract path with the right method', async () => {
    const money = { amountMinor: 100, currency: 'INR' };
    const emptyCart = {
      lines: [],
      totals: {
        itemCount: 0,
        subtotalMinor: 0,
        shippingMinor: 0,
        totalMinor: 0,
        freeShippingRemainingMinor: 0,
      },
      currency: 'INR',
    };
    const addr = {
      id: 'adr_1',
      fullName: 'A',
      phone: '+919000000001',
      line1: 'x',
      city: 'c',
      state: 's',
      pincode: '560001',
      isDefault: true,
    };
    const sellerProduct = {
      id: 'prd_1',
      status: 'active',
      title: 'T',
      description: '',
      categoryId: 'cat_kurtas',
      price: money,
      variants: [],
      images: [],
    };
    const received = {
      id: 'ord_1',
      placedAt: '2026-01-01T00:00:00Z',
      status: 'placed',
      items: [],
      total: money,
      shipTo: {
        fullName: 'A',
        phone: '+919000000001',
        line1: 'x',
        city: 'c',
        state: 's',
        pincode: '560001',
      },
    };
    const order = {
      id: 'ord_1',
      status: 'placed',
      paymentMethod: 'cod',
      placedAt: '2026-01-01T00:00:00Z',
      items: [],
      subtotal: money,
      shipping: money,
      total: money,
      shipTo: received.shipTo,
    };
    const fetchMock = mockFetch([
      { url: '/v1/wishlist', body: ['prd_1'] },
      { method: 'PUT', url: '/v1/wishlist/prd_1', status: 204 },
      { method: 'DELETE', url: '/v1/wishlist/prd_1', status: 204 },
      { url: '/v1/cart', body: emptyCart },
      { method: 'POST', url: '/v1/cart/items', body: emptyCart },
      { url: '/v1/addresses', body: [addr] },
      { method: 'POST', url: '/v1/addresses/adr_1/default', status: 204 },
      { method: 'POST', url: '/v1/addresses', status: 201, body: addr },
      { method: 'PUT', url: '/v1/addresses/adr_1', body: addr },
      { method: 'DELETE', url: '/v1/addresses/adr_1', status: 204 },
      { url: '/v1/orders/ord_missing', status: 404, body: { code: 'not_found' } },
      { url: '/v1/orders/ord_1', body: order },
      {
        url: '/v1/orders',
        body: [
          {
            id: 'ord_1',
            status: 'placed',
            placedAt: order.placedAt,
            total: money,
            itemCount: 1,
            firstItemTitle: 'T',
          },
        ],
      },
      {
        url: '/v1/seller/dashboard',
        body: {
          storeName: 'S',
          products: { active: 1, draft: 0, archived: 0 },
          unitsInStock: 3,
          openOrders: 0,
          revenue: money,
        },
      },
      { method: 'POST', url: '/v1/seller/products/prd_1/status', body: sellerProduct },
      { method: 'POST', url: '/v1/seller/products', status: 201, body: sellerProduct },
      { url: '/v1/seller/products/prd_1', body: sellerProduct },
      { url: '/v1/seller/products', body: [] },
      { method: 'PUT', url: '/v1/seller/variants/var_1/stock', status: 204 },
      { method: 'POST', url: '/v1/seller/orders/ord_1/ship', body: received },
      { url: '/v1/seller/orders/ord_1', body: received },
      { url: '/v1/seller/orders', body: [received] },
    ]);
    const wishlist = createHttpWishlistRepository(api);
    await expect(wishlist.listProductIds()).resolves.toEqual(['prd_1']);
    await wishlist.add('prd_1');
    await wishlist.remove('prd_1');

    const cart = createHttpCartRepository(api);
    await expect(cart.getCart()).resolves.toMatchObject({ lines: [] });
    await expect(cart.addItem('var_1')).resolves.toMatchObject({ currency: 'INR' });

    const addresses = createHttpAddressRepository(api);
    await expect(addresses.list()).resolves.toHaveLength(1);
    const input = {
      fullName: 'A',
      phone: '+919000000001',
      line1: 'x',
      city: 'c',
      state: 's',
      pincode: '560001',
    };
    await expect(addresses.save(input)).resolves.toMatchObject({ id: 'adr_1' });
    await expect(addresses.save(input, 'adr_1')).resolves.toMatchObject({ id: 'adr_1' });
    await addresses.setDefault('adr_1');
    await addresses.remove('adr_1');

    const orders = createHttpOrderRepository(api);
    await expect(orders.listOrders()).resolves.toHaveLength(1);
    await expect(orders.getOrder('ord_1')).resolves.toMatchObject({ id: 'ord_1' });
    await expect(orders.getOrder('ord_missing')).resolves.toBeNull();

    const seller = createHttpSellerRepository(api);
    await expect(seller.getDashboard()).resolves.toMatchObject({ storeName: 'S' });
    await expect(seller.listProducts('active')).resolves.toEqual([]);
    await expect(seller.getProduct('prd_1')).resolves.toMatchObject({ id: 'prd_1' });
    const draft = {
      title: 'Ok Kurta',
      description: '',
      categoryId: 'cat_kurtas',
      price: '1',
      variants: [{ size: 'M', colour: 'Black', stock: 1 }],
      images: [],
    };
    await expect(seller.saveProduct(draft, 'draft')).resolves.toMatchObject({ id: 'prd_1' });
    await expect(seller.setStatus('prd_1', 'archived')).resolves.toMatchObject({ id: 'prd_1' });
    await seller.setStock('var_1', 7);
    await expect(seller.listReceivedOrders()).resolves.toHaveLength(1);
    await expect(seller.getReceivedOrder('ord_1')).resolves.toMatchObject({ id: 'ord_1' });
    await expect(seller.markShipped('ord_1')).resolves.toMatchObject({ id: 'ord_1' });

    const methods = fetchMock.mock.calls.map(
      ([url, init]) =>
        `${init.method ?? 'GET'} ${String(url).replace('http://api.test', '').split('?')[0]}`,
    );
    expect(methods).toContain('PUT /v1/seller/variants/var_1/stock');
    expect(methods).toContain('DELETE /v1/addresses/adr_1');
  });
});
