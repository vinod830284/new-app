import { z } from 'zod';

import { apiClient } from '@/core/network/clients';

import { PAGE_SIZE } from '../model/constants';
import type { ProductDetail, ProductPage, ProductSummary } from '../model/types';

const productSummaryDto = z.object({
  id: z.number(),
  title: z.string(),
  price: z.number(),
  rating: z.number(),
  category: z.string(),
  thumbnail: z.url(),
});

const productDetailDto = productSummaryDto.extend({
  description: z.string(),
  brand: z.string().optional(),
  stock: z.number(),
  images: z.array(z.url()),
});

const productPageDto = z.object({
  products: z.array(productSummaryDto),
  total: z.number(),
  skip: z.number(),
  limit: z.number(),
});

// Request only the fields the list renders — smaller payloads, faster parsing.
const SUMMARY_FIELDS = 'title,price,rating,category,thumbnail';

function toSummary(dto: z.infer<typeof productSummaryDto>): ProductSummary {
  return {
    id: dto.id,
    title: dto.title,
    price: dto.price,
    rating: dto.rating,
    category: dto.category,
    thumbnailUrl: dto.thumbnail,
  };
}

function toPage(dto: z.infer<typeof productPageDto>): ProductPage {
  const nextOffset = dto.skip + dto.products.length;
  return {
    items: dto.products.map(toSummary),
    total: dto.total,
    nextOffset: dto.products.length > 0 && nextOffset < dto.total ? nextOffset : undefined,
  };
}

export const productsApi = {
  async list(params: {
    offset: number;
    search?: string;
    signal?: AbortSignal;
  }): Promise<ProductPage> {
    const path = params.search ? '/products/search' : '/products';
    const dto = await apiClient.request(path, {
      query: { q: params.search, limit: PAGE_SIZE, skip: params.offset, select: SUMMARY_FIELDS },
      schema: productPageDto,
      signal: params.signal,
    });
    return toPage(dto);
  },

  async getById(id: number, signal?: AbortSignal): Promise<ProductDetail> {
    const dto = await apiClient.request(`/products/${id}`, { schema: productDetailDto, signal });
    return {
      ...toSummary(dto),
      description: dto.description,
      brand: dto.brand,
      stock: dto.stock,
      imageUrl: dto.images[0] ?? dto.thumbnail,
    };
  },
};
