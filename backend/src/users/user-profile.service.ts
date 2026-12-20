import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { PrismaService } from '../prisma.service';
import { UpdateUserCredentialsDto, UpdateUserProfileDto } from './dto/update-user-profile.dto';

@Injectable()
export class UserProfileService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  async findProfile(userId: string, organizationId: string) {
    const membership = await this.prisma.membership.findUnique({
      where: { userId_organizationId: { userId, organizationId } },
      select: {
        role: true,
        profileName: true,
        avatarUrl: true,
        theme: true,
        user: { select: { id: true, name: true, email: true } },
      },
    });
    if (!membership) throw new NotFoundException('No tienes perfil en esta organización');

    return {
      userId: membership.user.id,
      email: membership.user.email,
      displayName: membership.profileName ?? membership.user.name ?? '',
      avatarUrl: membership.avatarUrl,
      theme: membership.theme,
      role: membership.role,
    };
  }

  async updateProfile(userId: string, organizationId: string, dto: UpdateUserProfileDto) {
    const data: Prisma.MembershipUpdateInput = {};
    if (dto.displayName !== undefined) {
      data.profileName = dto.displayName.trim() || null;
    }
    if (dto.theme !== undefined) data.theme = dto.theme;
    if (!Object.keys(data).length) throw new BadRequestException('No hay cambios para guardar');

    try {
      await this.prisma.membership.update({
        where: { userId_organizationId: { userId, organizationId } },
        data,
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
        throw new NotFoundException('No tienes perfil en esta organización');
      }
      throw error;
    }
    return this.findProfile(userId, organizationId);
  }

  async updateCredentials(userId: string, dto: UpdateUserCredentialsDto) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { email: true, password: true },
    });
    if (!user) throw new NotFoundException('Usuario no encontrado');

    const currentPasswordMatches = await bcrypt.compare(dto.currentPassword, user.password);
    if (!currentPasswordMatches) throw new BadRequestException('La contraseña actual no es correcta');

    const email = dto.email?.trim().toLowerCase();
    const nextPassword = dto.newPassword;
    const emailChanged = email !== undefined && email !== user.email;
    if (!emailChanged && !nextPassword) {
      throw new BadRequestException('Indica un correo nuevo o una contraseña nueva');
    }

    const data: Prisma.UserUpdateInput = {};
    if (emailChanged) data.email = email;
    if (nextPassword) data.password = await bcrypt.hash(nextPassword, 12);

    try {
      const updated = await this.prisma.user.update({
        where: { id: userId },
        data,
        select: { email: true },
      });
      return updated;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('Ese correo ya está registrado');
      }
      throw error;
    }
  }

  async saveAvatar(userId: string, organizationId: string, buffer: Buffer) {
    const extension = this.getImageExtension(buffer);
    const fileName = `${randomUUID()}.${extension}`;
    const relativeDirectory = join('user-avatars', organizationId, userId);
    const uploadsDirectory = resolve(
      this.config.get<string>('UPLOADS_DIR') ?? join(process.cwd(), 'uploads'),
    );
    const filePath = join(uploadsDirectory, relativeDirectory, fileName);

    await mkdir(dirname(filePath), { recursive: true });
    await writeFile(filePath, buffer, { flag: 'wx' });
    const avatarUrl = `/uploads/${relativeDirectory.replace(/\\/g, '/')}/${fileName}`;

    try {
      await this.prisma.membership.update({
        where: { userId_organizationId: { userId, organizationId } },
        data: { avatarUrl },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
        throw new NotFoundException('No tienes perfil en esta organización');
      }
      throw error;
    }
    return this.findProfile(userId, organizationId);
  }

  async removeAvatar(userId: string, organizationId: string) {
    try {
      await this.prisma.membership.update({
        where: { userId_organizationId: { userId, organizationId } },
        data: { avatarUrl: null },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
        throw new NotFoundException('No tienes perfil en esta organización');
      }
      throw error;
    }
    return this.findProfile(userId, organizationId);
  }

  private getImageExtension(buffer: Buffer) {
    const isPng = buffer.length >= 8
      && buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    if (isPng) return 'png';
    const isJpeg = buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    if (isJpeg) return 'jpg';
    throw new BadRequestException('El archivo no es una imagen PNG o JPG válida');
  }
}
