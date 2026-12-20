import * as bcrypt from 'bcrypt';
import { UserProfileService } from './user-profile.service';

describe('UserProfileService', () => {
  const prisma = {
    membership: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    user: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
  };
  const config = { get: jest.fn() };
  const service = new UserProfileService(prisma as never, config as never);

  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('returns the profile for the requested organization membership', async () => {
    prisma.membership.findUnique.mockResolvedValue({
      role: 'VENDEDOR',
      profileName: 'Ana en la tienda',
      avatarUrl: '/uploads/user-avatars/avatar.png',
      theme: 'dark',
      user: { id: 'user-1', name: 'Ana', email: 'ana@example.com' },
    });

    await expect(service.findProfile('user-1', 'org-1')).resolves.toEqual({
      userId: 'user-1',
      email: 'ana@example.com',
      displayName: 'Ana en la tienda',
      avatarUrl: '/uploads/user-avatars/avatar.png',
      theme: 'dark',
      role: 'VENDEDOR',
    });
    expect(prisma.membership.findUnique).toHaveBeenCalledWith(expect.objectContaining({
      where: { userId_organizationId: { userId: 'user-1', organizationId: 'org-1' } },
    }));
  });

  it('updates profile fields only on the active organization membership', async () => {
    prisma.membership.update.mockResolvedValue({});
    prisma.membership.findUnique.mockResolvedValue({
      role: 'CAJA',
      profileName: 'Caja tarde',
      avatarUrl: null,
      theme: 'light',
      user: { id: 'user-1', name: 'Ana', email: 'ana@example.com' },
    });

    await service.updateProfile('user-1', 'org-2', {
      displayName: ' Caja tarde ',
      theme: 'light',
    });

    expect(prisma.membership.update).toHaveBeenCalledWith({
      where: { userId_organizationId: { userId: 'user-1', organizationId: 'org-2' } },
      data: { profileName: 'Caja tarde', theme: 'light' },
    });
  });

  it('rejects credential updates when the current password is incorrect', async () => {
    prisma.user.findUnique.mockResolvedValue({
      email: 'ana@example.com',
      password: 'stored-hash',
    });
    jest.spyOn(bcrypt, 'compare').mockResolvedValue(false as never);

    await expect(service.updateCredentials('user-1', {
      currentPassword: 'wrong-password',
      newPassword: 'new-password-123',
    })).rejects.toThrow('La contraseña actual no es correcta');
    expect(prisma.user.update).not.toHaveBeenCalled();
  });
});
