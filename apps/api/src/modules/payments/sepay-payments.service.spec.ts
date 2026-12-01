import { createHmac } from 'node:crypto';
import {
  CareSessionStatus,
  PaymentTransactionStatus,
} from '../../generated/prisma/client';
import { SepayPaymentsService } from './sepay-payments.service';

describe('SepayPaymentsService.webhook careSession completion', () => {
  const secret = 'test-sepay-secret';

  function sign(body: Record<string, unknown>) {
    const raw = Buffer.from(JSON.stringify(body), 'utf8');
    const timestamp = String(Math.floor(Date.now() / 1000));
    const sig =
      'sha256=' +
      createHmac('sha256', secret)
        .update(`${timestamp}.`)
        .update(raw)
        .digest('hex');
    return { raw, timestamp, sig };
  }

  function makeService(outstandingAfter: string) {
    const careSessionUpdateMany = jest.fn().mockResolvedValue({ count: 1 });
    const invoiceRecord = {
      id: 'inv-1',
      invoiceCode: 'MDC000000000000000000000001',
      consultationId: 'con-1',
      currency: 'VND',
      status: 'OPEN',
      totalAmount: '200000',
      paymentBankCode: 'MB',
      paymentAccountNumber: '0123456789',
      refundRequestedAt: null,
      refundRequestedAmount: null,
    };
    const tx = {
      $queryRaw: jest
        .fn()
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ id: 'inv-1' }]),
      invoice: {
        findUnique: jest.fn().mockResolvedValue({ id: 'inv-1' }),
        findUniqueOrThrow: jest.fn().mockResolvedValue(invoiceRecord),
      },
      paymentTransaction: {
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({
          id: 'tx-1',
          status: PaymentTransactionStatus.SUCCESS,
        }),
      },
      careSession: { updateMany: careSessionUpdateMany },
    };
    const prisma = {
      schemaName: 'public',
      $transaction: jest.fn((fn: (client: typeof tx) => Promise<unknown>) =>
        fn(tx),
      ),
    };
    const config = {
      get: jest.fn((key: string) =>
        key === 'SEPAY_WEBHOOK_SECRET' ? secret : undefined,
      ),
    };
    const invoices = {
      summary: jest
        .fn()
        .mockResolvedValueOnce({
          outstandingAmount: '200000',
          refundedAmount: '0',
        })
        .mockResolvedValueOnce({
          outstandingAmount: outstandingAfter,
          refundedAmount: '0',
        }),
    };
    const audit = { record: jest.fn().mockResolvedValue(undefined) };
    const service = new SepayPaymentsService(
      prisma as never,
      config as never,
      invoices as never,
      audit as never,
    );
    return { service, careSessionUpdateMany };
  }

  const basePayload = {
    id: 1001,
    gateway: 'MBBank',
    accountNumber: '0123456789',
    transactionDate: '2026-12-01 12:00:00',
    transferType: 'in',
    transferAmount: 200000,
    code: 'MDC000000000000000000000001',
    content: 'Thanh toan MDC000000000000000000000001',
    referenceCode: 'FT26335001',
  };

  it('marks WAITING_PAYMENT careSession as COMPLETED when fully paid', async () => {
    const { service, careSessionUpdateMany } = makeService('0');
    const { raw, timestamp, sig } = sign(basePayload);
    await service.webhook(raw, sig, timestamp);
    expect(careSessionUpdateMany).toHaveBeenCalledWith({
      where: {
        consultation: { id: 'con-1' },
        status: CareSessionStatus.WAITING_PAYMENT,
      },
      data: { status: CareSessionStatus.COMPLETED },
    });
  });

  it('leaves careSession untouched on partial payment', async () => {
    const { service, careSessionUpdateMany } = makeService('50000');
    const { raw, timestamp, sig } = sign({
      ...basePayload,
      id: 1002,
      transferAmount: 150000,
    });
    await service.webhook(raw, sig, timestamp);
    expect(careSessionUpdateMany).not.toHaveBeenCalled();
  });
});
