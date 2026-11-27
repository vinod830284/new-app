/**
 * The API contract (docs/api/openapi.yaml) must cover every method of the app's repository
 * contracts: each one needs an operation tagged `x-repository-method: <Interface>.<method>`, or an
 * entry in `x-server-internal`. Fails when someone adds a repository method without updating the
 * contract (or the reverse). Plain JS: app TypeScript has no Node types.
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '../..');
const CONTRACT_FILES = [
  'src/features/auth/model/authRepository.ts',
  'src/features/catalog/model/catalogRepository.ts',
  'src/features/catalog/model/recentlyViewedRepository.ts',
  'src/features/orders/model/repositories.ts',
  'src/features/seller/model/sellerRepository.ts',
  'src/features/wishlist/model/wishlistRepository.ts',
];

/** `export interface XRepository { method(...): ...; }` → ['XRepository.method', ...] */
function contractMethods(source) {
  const methods = [];
  const iface = /export interface (\w+Repository)\s*\{([\s\S]*?)\n\}/g;
  let match;
  while ((match = iface.exec(source))) {
    const [, name, body] = match;
    const withoutComments = body.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    const method = /^\s{2}(\w+)\s*\(/gm;
    let m;
    while ((m = method.exec(withoutComments))) methods.push(`${name}.${m[1]}`);
  }
  return methods;
}

const spec = fs.readFileSync(path.join(ROOT, 'docs/api/openapi.yaml'), 'utf8');
const mapped = new Set(
  [...spec.matchAll(/x-repository-method:\s*(\w+\.\w+)/g)].map(match => match[1]),
);
const internalBlock = /x-server-internal:\n((?:\s+(?:#.*|- \S+)\n)+)/.exec(spec);
const internal = new Set(
  internalBlock ? [...internalBlock[1].matchAll(/- (\w+\.\w+)/g)].map(match => match[1]) : [],
);
const declared = CONTRACT_FILES.flatMap(file =>
  contractMethods(fs.readFileSync(path.join(ROOT, file), 'utf8')),
);

describe('OpenAPI contract', () => {
  it('finds the repository contracts (guards the parser itself)', () => {
    expect(declared).toEqual(
      expect.arrayContaining([
        'AuthRepository.requestOtp',
        'CatalogRepository.listProducts',
        'CatalogRepository.suggest',
        'RecentlyViewedRepository.record',
        'CartRepository.getCart',
        'OrderRepository.placeOrder',
        'SellerRepository.saveProduct',
        'WishlistRepository.add',
      ]),
    );
    expect(declared.length).toBeGreaterThanOrEqual(30);
  });

  it('has an operation (or a server-internal entry) for every repository method', () => {
    const missing = declared.filter(method => !mapped.has(method) && !internal.has(method));
    expect(missing).toEqual([]);
  });

  it('only references methods that exist', () => {
    const known = new Set(declared);
    const stale = [...mapped, ...internal].filter(method => !known.has(method));
    expect(stale).toEqual([]);
  });

  it('places orders with an Idempotency-Key and the expected total', () => {
    const placeOrder = spec.slice(spec.indexOf('operationId: placeOrder'));
    const block = placeOrder.slice(0, placeOrder.indexOf('\n  /v1/'));
    expect(block).toContain('name: Idempotency-Key');
    expect(block).toContain('required: true');
    expect(block).toContain('expectedTotalMinor');
  });

  it('never takes a user or seller id for the caller (identity comes from the token)', () => {
    const appPaths = spec
      .slice(spec.indexOf('\npaths:'), spec.indexOf('\ncomponents:'))
      .split('\n  /v1/')
      .filter(block => !block.startsWith('admin/'));
    for (const block of appPaths) {
      expect(block).not.toMatch(/name: (userId|sellerId)\b/);
    }
  });
});
