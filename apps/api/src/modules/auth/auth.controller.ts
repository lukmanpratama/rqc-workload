import { Body, Controller, Get, HttpCode, Post, Req, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '@rqc/shared';
import {
  type ChangePasswordInput,
  changePasswordSchema,
  type LoginInput,
  loginSchema,
} from '@rqc/validation';
import type { Request, Response } from 'express';

import { ResponseMessage } from '../../common/decorators/response-message.decorator.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { AllowPendingPasswordChange, CurrentUser, Public } from './auth.decorators.js';
import { AuthService } from './auth.service.js';
import { SessionService } from './session.service.js';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly sessions: SessionService,
  ) {}

  @Public()
  @Post('login')
  @HttpCode(200)
  @ResponseMessage('Berhasil masuk')
  async login(
    @Body(new ZodValidationPipe(loginSchema)) body: LoginInput,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AuthUser> {
    const user = await this.authService.verifyCredentials(body, request.ip ?? 'unknown');
    await this.sessions.start(user.id, response);
    return user;
  }

  @Public()
  @Post('logout')
  @HttpCode(200)
  @ResponseMessage('Berhasil keluar')
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.sessions.end(request, response);
  }

  @AllowPendingPasswordChange()
  @Get('me')
  me(@CurrentUser() user: AuthUser): AuthUser {
    return user;
  }

  @AllowPendingPasswordChange()
  @Post('change-password')
  @HttpCode(200)
  @ResponseMessage('Password berhasil diganti')
  async changePassword(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(changePasswordSchema)) body: ChangePasswordInput,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AuthUser> {
    const updated = await this.authService.changePassword(user, body, request.ip ?? 'unknown');
    // Semua sesi lama sudah dicabut; perangkat ini mendapat sesi baru.
    await this.sessions.start(user.id, response);
    return updated;
  }
}
