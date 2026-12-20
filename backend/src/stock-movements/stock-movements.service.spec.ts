import { StockMovementService } from './stock-movements.service';

describe('StockMovementService', () => {
  it('deducts outgoing stock across FIFO batches and records one movement per batch', async () => {
    const tx = {
      product: { findFirst: jest.fn().mockResolvedValue({ id: 'product-1' }) },
      inventoryItem: {
        upsert: jest.fn()
          .mockResolvedValueOnce({ id: 'inventory-1' })
          .mockResolvedValueOnce({ id: 'inventory-1', quantity: 0 }),
      },
      batch: {
        findMany: jest.fn().mockResolvedValue([
          { id: 'batch-1', currentQuantity: 3, unitCost: 2, status: 'ACTIVO' },
          { id: 'batch-2', currentQuantity: 4, unitCost: 3, status: 'ACTIVO' },
        ]),
        update: jest.fn()
          .mockResolvedValueOnce({ id: 'batch-1', currentQuantity: 0, status: 'AGOTADO' })
          .mockResolvedValueOnce({ id: 'batch-2', currentQuantity: 2, status: 'ACTIVO' }),
      },
      stockMovement: {
        create: jest.fn()
          .mockResolvedValueOnce({ id: 'movement-1' })
          .mockResolvedValueOnce({ id: 'movement-2' }),
      },
    };
    const prisma = {
      $transaction: jest.fn((callback: (transaction: typeof tx) => unknown) => callback(tx)),
    };
    const service = new StockMovementService(prisma as never);

    const result = await service.adjustStock(
      'product-1',
      'org-1',
      -5,
      'MERMA',
      'user-1',
    );

    expect(tx.batch.update).toHaveBeenNthCalledWith(1, {
      where: { id: 'batch-1' },
      data: { currentQuantity: 0, status: 'AGOTADO' },
    });
    expect(tx.batch.update).toHaveBeenNthCalledWith(2, {
      where: { id: 'batch-2' },
      data: { currentQuantity: 2 },
    });
    expect(tx.stockMovement.create).toHaveBeenNthCalledWith(1, {
      data: expect.objectContaining({ batchId: 'batch-1', quantity: 3, isPositive: false }),
    });
    expect(tx.stockMovement.create).toHaveBeenNthCalledWith(2, {
      data: expect.objectContaining({ batchId: 'batch-2', quantity: 2, isPositive: false }),
    });
    expect(result.batch).toBeNull();
  });

  it('rejects zero or non-finite stock adjustments', async () => {
    const prisma = { $transaction: jest.fn() };
    const service = new StockMovementService(prisma as never);

    await expect(service.adjustStock('product-1', 'org-1', 0, 'MERMA', 'user-1'))
      .rejects.toThrow('Stock adjustment quantity must be a non-zero number');
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('creates a batch for incoming stock when no supplier batch number is provided', async () => {
    const tx = {
      product: { findFirst: jest.fn().mockResolvedValue({ id: 'product-1' }) },
      inventoryItem: {
        upsert: jest.fn()
          .mockResolvedValueOnce({ id: 'inventory-1' })
          .mockResolvedValueOnce({ id: 'inventory-1', quantity: 5 }),
      },
      batch: {
        create: jest.fn().mockResolvedValue({
          id: 'batch-1',
          batchNumber: 'MOV-generated',
          currentQuantity: 5,
          unitCost: 2,
          status: 'ACTIVO',
        }),
        findMany: jest.fn().mockResolvedValue([
          { currentQuantity: 5, unitCost: 2 },
        ]),
      },
      stockMovement: {
        create: jest.fn().mockResolvedValue({ id: 'movement-1' }),
      },
    };
    const prisma = {
      $transaction: jest.fn((callback: (transaction: typeof tx) => unknown) => callback(tx)),
    };
    const service = new StockMovementService(prisma as never);

    await service.adjustStock(
      'product-1',
      'org-1',
      5,
      'ENTRADA_INICIAL',
      'user-1',
      { unitCost: 2 },
    );

    const batchCreate = tx.batch.create.mock.calls[0][0];
    expect(batchCreate.data.batchNumber).toMatch(/^MOV-/);
    expect(batchCreate.data).toMatchObject({
      productId: 'product-1',
      organizationId: 'org-1',
      currentQuantity: 5,
      initialQuantity: 5,
      unitCost: 2,
    });
    expect(tx.stockMovement.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ batchId: 'batch-1', quantity: 5, isPositive: true }),
    }));
  });
});
