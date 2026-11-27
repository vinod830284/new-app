import { Controller, Get, Param, Query } from '@nestjs/common';
import { z } from 'zod';

import { Public } from '../auth/auth.decorators';
import { validate } from '../common/validate';
import { CatalogService, facetQuerySchema, productQuerySchema, suggestQuerySchema } from './catalog.service';

const idsQuery = z.object({
  ids: z
    .string()
    .transform(value => value.split(',').map(id => id.trim()).filter(Boolean))
    .pipe(z.array(z.string().max(100)).max(100)),
});

@Public()
@Controller('v1')
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Get('categories')
  categories() {
    return this.catalog.listCategories();
  }

  @Get('products')
  products(@Query() query: unknown) {
    return this.catalog.listProducts(validate(productQuerySchema, query));
  }

  @Get('products/summaries')
  summaries(@Query() query: unknown) {
    return this.catalog.getSummaries(validate(idsQuery, query).ids);
  }

  @Get('products/:productId')
  product(@Param('productId') id: string) {
    return this.catalog.getProduct(id);
  }

  @Get('catalog/facets')
  facets(@Query() query: unknown) {
    return this.catalog.listFacets(validate(facetQuerySchema, query));
  }

  @Get('search/suggest')
  suggest(@Query() query: unknown) {
    return this.catalog.suggest(validate(suggestQuerySchema, query));
  }
}
