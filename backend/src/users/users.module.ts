import { Module } from '@nestjs/common';
import { UsersRepository } from './repositories/users.repository';
import { UsersService } from './users.service';
import { PrismaModule } from '../prisma.module';
import { PlatformUsersController } from './platform-users.controller';
import { UserProfileController } from './user-profile.controller';
import { UserProfileService } from './user-profile.service';

@Module({
  imports: [PrismaModule],
  controllers: [PlatformUsersController, UserProfileController],
  providers: [UsersRepository, UsersService, UserProfileService],
  exports: [UsersService],
})
export class UsersModule {}
