import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiServiceUnavailableResponse, ApiTags } from '@nestjs/swagger';
import type { HealthStatus } from '@rqc/validation';

import { ResponseMessage } from '../common/decorators/response-message.decorator.js';
import { Public } from '../modules/auth/auth.decorators.js';
import { HealthService } from './health.service.js';

@ApiTags('health')
@Public()
@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get()
  @ResponseMessage('Sistem sehat')
  @ApiOkResponse({ description: 'API dan database berjalan' })
  @ApiServiceUnavailableResponse({ description: 'Database tidak dapat dihubungi' })
  check(): Promise<HealthStatus> {
    return this.healthService.check();
  }
}
