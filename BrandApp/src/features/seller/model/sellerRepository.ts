import type { ProductDraft, ProductStatus } from './productForm';
import type { ReceivedOrder, SellerDashboard, SellerProduct, SellerProductSummary } from './types';

/**
 * CLIENT contract of the seller API (docs/api/seller.md). No user or seller id parameter: the
 * server takes the seller from the access token and scopes every query to it.
 */
export interface SellerRepository {
  getDashboard(): Promise<SellerDashboard>;
  listProducts(status?: ProductStatus): Promise<SellerProductSummary[]>;
  getProduct(id: string): Promise<SellerProduct | null>;
  /**
   * Create (no id) or update. `loadedStock` (variant key "size|colour" → stock when the form was
   * opened) makes stock writes compare-and-set: orders that changed stock meanwhile are not undone
   * (error `stock_changed`).
   */
  saveProduct(
    draft: ProductDraft,
    status: ProductStatus,
    id?: string,
    loadedStock?: Record<string, number>,
  ): Promise<SellerProduct>;
  /** Publish / unpublish / archive (publishing re-validates). Never touches stock. */
  setStatus(id: string, status: ProductStatus): Promise<SellerProduct>;
  setStock(variantId: string, stock: number): Promise<void>;
  listReceivedOrders(): Promise<ReceivedOrder[]>;
  getReceivedOrder(orderId: string): Promise<ReceivedOrder | null>;
  markShipped(orderId: string): Promise<ReceivedOrder>;
}
