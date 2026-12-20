import { InventoryService } from './inventory.service';

describe('InventoryService', () => {
  it('filters low stock using per-product thresholds and reserved quantities', async () => {
    const rows = [
      { quantity: 8, reserved: 2, product: { lowStockThreshold: 10 } },
      { quantity: 15, reserved: 0, product: { lowStockThreshold: 20 } },
      { quantity: 12, reserved: 2, product: { lowStockThreshold: 10 } },
      { quantity: 4, reserved: 4, product: { lowStockThreshold: 10 } },
    ];
    const prisma = { inventoryItem: { findMany: jest.fn().mockResolvedValue(rows) } };
    const service = new InventoryService(prisma as never);

    await expect(service.getLowStockItems('org-1')).resolves.toEqual(rows.slice(0, 3));
  });
});
