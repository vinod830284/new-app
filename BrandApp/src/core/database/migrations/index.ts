import type { Migration } from '../migrate';

import { migration0001Catalog } from './0001_catalog';
import { migration0002Accounts } from './0002_accounts';
import { migration0003Wishlist } from './0003_wishlist';
import { migration0004PhoneAuth } from './0004_phone_auth';
import { migration0005Orders } from './0005_orders';
import { migration0006SellerFulfilment } from './0006_seller_fulfilment';
import { migration0007Commerce } from './0007_commerce';
import { migration0008RecentlyViewed } from './0008_recently_viewed';

/** Ordered, append-only. Add new files as 000N_<name>.ts and append here. */
export const migrations: readonly Migration[] = [
  migration0001Catalog,
  migration0002Accounts,
  migration0003Wishlist,
  migration0004PhoneAuth,
  migration0005Orders,
  migration0006SellerFulfilment,
  migration0007Commerce,
  migration0008RecentlyViewed,
];
