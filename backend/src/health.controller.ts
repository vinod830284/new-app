import { Controller, Get } from '@nestjs/common';

import { Public } from './auth/auth.decorators';
import { PrismaService } from './prisma.service';

@Public()
@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async health() {
    await this.prisma.$queryRaw`SELECT 1`;
    return { status: 'ok' };
  }
}
