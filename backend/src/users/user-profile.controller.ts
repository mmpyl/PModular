import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Patch,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Request } from 'express';
import { CurrentOrg } from '../auth/decorators/current-org.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { TenantGuard } from '../auth/guards/tenant.guard';
import { UpdateUserCredentialsDto, UpdateUserProfileDto } from './dto/update-user-profile.dto';
import { UserProfileService } from './user-profile.service';

type AuthenticatedUser = { sub: string };

@Controller('users/me')
@UseGuards(JwtAuthGuard, TenantGuard)
export class UserProfileController {
  constructor(private readonly profileService: UserProfileService) {}

  @Get()
  getProfile(@CurrentUser() user: AuthenticatedUser, @CurrentOrg() organizationId: string) {
    return this.profileService.findProfile(user.sub, organizationId);
  }

  @Patch()
  updateProfile(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentOrg() organizationId: string,
    @Body() dto: UpdateUserProfileDto,
  ) {
    return this.profileService.updateProfile(user.sub, organizationId, dto);
  }

  @Patch('credentials')
  updateCredentials(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateUserCredentialsDto,
  ) {
    return this.profileService.updateCredentials(user.sub, dto);
  }

  @Post('avatar')
  @UseInterceptors(FileInterceptor('file', {
    limits: { fileSize: 2 * 1024 * 1024 },
    fileFilter: (_request: Request, file: { mimetype: string }, callback: (error: Error | null, acceptFile: boolean) => void) => {
      callback(null, ['image/png', 'image/jpeg'].includes(file.mimetype));
    },
  }))
  uploadAvatar(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentOrg() organizationId: string,
    @UploadedFile() file: { buffer: Buffer } | undefined,
  ) {
    if (!file) throw new BadRequestException('Selecciona una imagen PNG o JPG de hasta 2 MB');
    return this.profileService.saveAvatar(user.sub, organizationId, file.buffer);
  }

  @Delete('avatar')
  removeAvatar(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentOrg() organizationId: string,
  ) {
    return this.profileService.removeAvatar(user.sub, organizationId);
  }
}
