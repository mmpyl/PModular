import { Body, Controller, Get, Post, UseGuards, Req, BadRequestException } from '@nestjs/common';
import { OrgRoles } from './decorators/org-roles.decorator';
import { LoginDto } from './dto/login.dto';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { OrgRolesGuard } from './guards/org-roles.guard';
import { AuthService } from './auth.service';
import { MembershipsService } from '../memberships/memberships.service';
import { CreateUserDto } from '../users/dto/create-user.dto';
import { Request } from 'express';

export class SelectOrganizationDto {
  organizationId!: string;
}

export class PlatformLoginDto {
  email!: string;
  password!: string;
}

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly membershipsService: MembershipsService,
  ) {}

  @Post('register')
  register(@Body() dto: CreateUserDto) {
    return this.authService.register(dto);
  }

  @Post('login')
  login(@Body() dto: LoginDto) {
    return this.authService.login(dto);
  }

  /**
   * Endpoint específico para autenticar usuarios de plataforma.
   */
  @Post('platform/login')
  platformLogin(@Body() dto: LoginDto) {
    return this.authService.platformLogin(dto);
  }

  @Post('select-organization')
  @UseGuards(JwtAuthGuard)
  selectOrganization(@Body() dto: SelectOrganizationDto, @Req() req: Request) {
    const user = req.user as { sub: string; organizationId?: string };
    const organizationId = dto?.organizationId ?? user.organizationId;

    if (!organizationId) {
      throw new BadRequestException('OrganizationId is required');
    }

    return this.authService.selectOrganization(user.sub, organizationId);
  }

  @Get('memberships')
  @UseGuards(JwtAuthGuard)
  async getMemberships(@Req() req: Request) {
    const user = req.user as { sub: string };
    const memberships = await this.membershipsService.findByUser(user.sub);
    return memberships;
  }

  @Get('admin-check')
  @UseGuards(JwtAuthGuard, OrgRolesGuard)
  @OrgRoles('ADMIN', 'OWNER')
  adminCheck() {
    return { ok: true };
  }
}
