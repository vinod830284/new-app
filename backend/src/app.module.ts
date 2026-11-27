import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';

import { AdminController } from './admin/admin.controller';
import { AppConfigController } from './app-config/app-config.controller';
import { AuthController } from './auth/auth.controller';
import { AuthGuard } from './auth/auth.guard';
import { AuthService } from './auth/auth.service';
import { TokensService } from './auth/tokens.service';
import { CatalogController } from './catalog/catalog.controller';
import { CatalogService } from './catalog/catalog.service';
import { RecentlyViewedController } from './catalog/recently-viewed.controller';
import { ErrorFilter } from './common/error.filter';
import { HealthController } from './health.controller';
import { AddressService } from './orders/address.service';
import { CartService } from './orders/cart.service';
import { OrderService } from './orders/order.service';
import { OrdersController } from './orders/orders.controller';
import { PrismaService } from './prisma.service';
import { SellerController } from './seller/seller.controller';
import { SellerService } from './seller/seller.service';
import { WishlistController } from './wishlist/wishlist.controller';

@Module({
  imports: [
    JwtModule.register({}),
    // Default per-IP limit; sign-in routes set tighter ones.
    // e2e tests make hundreds of requests from one IP; the business limits (OTP) still apply there.
    ThrottlerModule.forRoot({
      throttlers: [{ ttl: 60_000, limit: 300 }],
      skipIf: () => process.env.NODE_ENV === 'test',
    }),
  ],
  controllers: [
    HealthController,
    AppConfigController,
    AuthController,
    CatalogController,
    RecentlyViewedController,
    WishlistController,
    OrdersController,
    SellerController,
    AdminController,
  ],
  providers: [
    PrismaService,
    TokensService,
    AuthService,
    CatalogService,
    CartService,
    AddressService,
    OrderService,
    SellerService,
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_FILTER, useClass: ErrorFilter },
  ],
})
export class AppModule {}
