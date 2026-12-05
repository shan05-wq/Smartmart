import assert from 'node:assert/strict';
import {
  calculateCashbookDailySummary,
  calculateCustomerKhataCollection,
  calculateCustomerKhataSaleUpdate,
  calculateDailyClosingVariance,
  calculateEmployeePayroll,
  calculateInstallmentCreation,
  calculateInstallmentPaymentUpdate,
  calculateInventoryValuation,
  calculatePosTotals,
  calculateProfitAndLoss,
  calculateSupplierPaymentUpdate,
  calculateSupplierPurchaseUpdate,
  resolveAndValidatePosPayments,
} from '../calculations';
import { buildWhatsAppOrderUrl, normalizePakistaniPhone } from '../formatters';
import {
  businessSettingsSchema,
  cashbookEntrySchema,
  dailyClosingSchema,
  employeeFormSchema,
  productFormSchema,
  stockAdjustmentSchema,
} from '../validation';

let passed = 0;

function runTest(name: string, fn: () => void): void {
  fn();
  passed++;
  console.log(`PASS: ${name}`);
}

runTest('calculatePosTotals: weighted items, loyalty cap, tax, earned points', () => {
  const res = calculatePosTotals({
    items: [
      { quantity: 0.75, unitPrice: 400 }, // 300
      { quantity: 2, unitPrice: 1250 }, // 2500
    ],
    discountAmount: 200,
    redeemPointsRequested: 5000, // exceeds available (400) & remaining
    availableLoyaltyPoints: 400,
    hasCustomer: true,
    taxRatePercent: 5,
    loyaltySpendUnit: 1000,
    loyaltyPointsPerUnit: 50,
  });

  assert.equal(res.subtotal, 2800);
  assert.equal(res.manualDiscount, 200);
  assert.equal(res.actualPointsRedeemed, 400);
  assert.equal(res.effectiveDiscount, 600);
  assert.equal(res.taxableAmount, 2200);
  assert.equal(res.taxAmount, 110);
  assert.equal(res.grandTotal, 2310);
  assert.equal(res.loyaltyPointsEarned, 100); // floor(2310 / 1000) * 50
});

runTest('calculatePosTotals: walk-in customer ignores loyalty points & caps redemption to bill', () => {
  const walkIn = calculatePosTotals({
    items: [{ quantity: 1, unitPrice: 500 }],
    discountAmount: 100,
    redeemPointsRequested: 200,
    availableLoyaltyPoints: 200,
    hasCustomer: false,
    taxRatePercent: 0,
    loyaltySpendUnit: 1000,
    loyaltyPointsPerUnit: 50,
  });
  assert.equal(walkIn.actualPointsRedeemed, 0);
  assert.equal(walkIn.grandTotal, 400);
  assert.equal(walkIn.loyaltyPointsEarned, 0);

  const capped = calculatePosTotals({
    items: [{ quantity: 1, unitPrice: 500 }],
    discountAmount: 450,
    redeemPointsRequested: 300,
    availableLoyaltyPoints: 300,
    hasCustomer: true,
    taxRatePercent: 0,
    loyaltySpendUnit: 0,
    loyaltyPointsPerUnit: 0,
  });
  assert.equal(capped.actualPointsRedeemed, 50);
  assert.equal(capped.effectiveDiscount, 500);
  assert.equal(capped.grandTotal, 0);
});

runTest('resolveAndValidatePosPayments: cash change, under-tender error, split & credit guards', () => {
  const cashOk = resolveAndValidatePosPayments({
    paymentMethod: 'cash',
    grandTotal: 1450,
    cashTendered: 2000,
    hasCustomer: false,
  });
  assert.equal(cashOk.paidCash, 1450);
  assert.equal(cashOk.changeReturned, 550);

  assert.throws(
    () =>
      resolveAndValidatePosPayments({
        paymentMethod: 'cash',
        grandTotal: 1450,
        cashTendered: 1000,
        hasCustomer: false,
      }),
    /less than Grand Total/,
  );

  const splitOk = resolveAndValidatePosPayments({
    paymentMethod: 'split',
    grandTotal: 3000,
    paidCash: 1000,
    paidBank: 500,
    paidWallet: 500,
    creditAmount: 1000,
    hasCustomer: true,
  });
  assert.equal(splitOk.amountPaid, 2000);
  assert.equal(splitOk.creditAmount, 1000);

  assert.throws(
    () =>
      resolveAndValidatePosPayments({
        paymentMethod: 'split',
        grandTotal: 3000,
        paidCash: 1000,
        creditAmount: 1500,
        hasCustomer: true,
      }),
    /must match Grand Total/,
  );

  assert.throws(
    () =>
      resolveAndValidatePosPayments({
        paymentMethod: 'credit',
        grandTotal: 500,
        hasCustomer: false,
      }),
    /Select a customer account/,
  );
});

runTest('Customer Khata sale update and collection with overpayment guard', () => {
  const afterSale = calculateCustomerKhataSaleUpdate(
    {
      totalPurchases: 10000,
      totalPaid: 7000,
      outstandingBalance: 3000,
      loyaltyPoints: 150,
    },
    {
      totalAmount: 2500,
      amountPaid: 1000,
      creditAmount: 1500,
      loyaltyPointsEarned: 50,
      loyaltyPointsRedeemed: 25,
    },
  );
  assert.equal(afterSale.newPurchases, 12500);
  assert.equal(afterSale.newPaid, 8000);
  assert.equal(afterSale.newBalance, 4500);
  assert.equal(afterSale.newPoints, 175);

  const afterPay = calculateCustomerKhataCollection(
    { totalPurchases: 12500, totalPaid: 8000, outstandingBalance: 4500 },
    2000,
  );
  assert.equal(afterPay.applied, 2000);
  assert.equal(afterPay.newPaid, 10000);
  assert.equal(afterPay.newBalance, 2500);

  assert.throws(
    () =>
      calculateCustomerKhataCollection(
        { totalPurchases: 12500, totalPaid: 10000, outstandingBalance: 2500 },
        3000,
      ),
    /exceeds outstanding Khata balance/,
  );
});

runTest('Supplier purchase update (partial payment) and supplier payment with guards', () => {
  const afterBill = calculateSupplierPurchaseUpdate(
    { totalPurchases: 50000, totalPaid: 30000, outstandingPayable: 20000 },
    { quantity: 10, unitCost: 1500, paidAmount: 5000 },
  );
  assert.equal(afterBill.totalAmount, 15000);
  assert.equal(afterBill.balanceAfterBill, 35000);
  assert.equal(afterBill.newTotalPurchases, 65000);
  assert.equal(afterBill.newTotalPaid, 35000);
  assert.equal(afterBill.newPayable, 30000);

  assert.throws(
    () =>
      calculateSupplierPurchaseUpdate(
        { totalPurchases: 0, totalPaid: 0, outstandingPayable: 0 },
        { quantity: 5, unitCost: 100, paidAmount: 600 },
      ),
    /cannot exceed bill total/,
  );

  const afterPay = calculateSupplierPaymentUpdate(
    { totalPurchases: 65000, totalPaid: 35000, outstandingPayable: 30000 },
    10000,
  );
  assert.equal(afterPay.newPayable, 20000);

  assert.throws(
    () =>
      calculateSupplierPaymentUpdate(
        { totalPurchases: 65000, totalPaid: 45000, outstandingPayable: 20000 },
        25000,
      ),
    /exceeds supplier payable/,
  );
});

runTest('Cashbook daily summary & daily closing variance', () => {
  const summary = calculateCashbookDailySummary(
    [
      {
        id: '1',
        businessId: 'b1',
        date: '2026-04-10',
        type: 'opening',
        direction: 'in',
        channel: 'cash',
        amount: 5000,
        description: 'Opening drawer',
        actorUid: 'u1',
      },
      {
        id: '2',
        businessId: 'b1',
        date: '2026-04-10',
        type: 'cash_sale',
        direction: 'in',
        channel: 'cash',
        amount: 12000,
        description: 'POS cash',
        actorUid: 'u1',
      },
      {
        id: '3',
        businessId: 'b1',
        date: '2026-04-10',
        type: 'expense',
        direction: 'out',
        channel: 'cash',
        amount: 1500,
        description: 'Tea & cleaning',
        actorUid: 'u1',
      },
      {
        id: '4',
        businessId: 'b1',
        date: '2026-04-10',
        type: 'cash_sale',
        direction: 'in',
        channel: 'easypaisa',
        amount: 3400,
        description: 'Easypaisa sale',
        actorUid: 'u1',
      },
      {
        id: '5',
        businessId: 'b1',
        date: '2026-04-09',
        type: 'cash_sale',
        direction: 'in',
        channel: 'cash',
        amount: 99999,
        description: 'Previous day ignored',
        actorUid: 'u1',
      },
    ],
    '2026-04-10',
  );

  assert.equal(summary.openingCash, 5000);
  assert.equal(summary.totalCashIn, 12000);
  assert.equal(summary.totalCashOut, 1500);
  assert.equal(summary.expectedClosingCash, 15500);
  assert.equal(summary.easypaisaNet, 3400);
  assert.equal(summary.bankNet, 0);

  assert.deepEqual(calculateDailyClosingVariance(15500, 15500), {
    difference: 0,
    status: 'balanced',
  });
  assert.deepEqual(calculateDailyClosingVariance(15500, 15750), {
    difference: 250,
    status: 'surplus',
  });
  assert.deepEqual(calculateDailyClosingVariance(15500, 15000), {
    difference: -500,
    status: 'shortage',
  });
});

runTest('Staff payroll with absences, half-days, manual deductions & advances', () => {
  const payroll = calculateEmployeePayroll({
    employee: {
      id: 'emp1',
      monthlySalary: 45000,
      perAbsenceDeduction: 1500,
    },
    attendance: [
      { id: 'a1', businessId: 'b1', employeeId: 'emp1', employeeName: 'Ali', date: '2026-04-01', status: 'present', actorUid: 'u1' },
      { id: 'a2', businessId: 'b1', employeeId: 'emp1', employeeName: 'Ali', date: '2026-04-02', status: 'absent', actorUid: 'u1' },
      { id: 'a3', businessId: 'b1', employeeId: 'emp1', employeeName: 'Ali', date: '2026-04-03', status: 'half_day', actorUid: 'u1' },
      { id: 'a4', businessId: 'b1', employeeId: 'emp1', employeeName: 'Ali', date: '2026-03-28', status: 'absent', actorUid: 'u1' },
    ],
    salaryPayments: [
      { id: 'sp1', businessId: 'b1', employeeId: 'emp1', employeeName: 'Ali', month: '2026-04', type: 'advance', amount: 5000, paymentMode: 'cash', actorUid: 'u1' },
      { id: 'sp2', businessId: 'b1', employeeId: 'emp1', employeeName: 'Ali', month: '2026-04', type: 'deduction', amount: 750, paymentMode: 'cash', actorUid: 'u1' },
      { id: 'sp3', businessId: 'b1', employeeId: 'emp1', employeeName: 'Ali', month: '2026-04', type: 'salary_payout', amount: 10000, paymentMode: 'bank_transfer', actorUid: 'u1' },
    ],
    month: '2026-04',
  });

  assert.equal(payroll.absences, 1);
  assert.equal(payroll.halfDays, 1);
  assert.equal(payroll.attendanceDeduction, 2250); // 1.5 * 1500
  assert.equal(payroll.manualDeductions, 750);
  assert.equal(payroll.advancesAndPayouts, 15000);
  assert.equal(payroll.remainingPayable, 27000); // 45000 - 2250 - 750 - 15000
});

runTest('Profit & Loss excludes reversed sales and filters by date range', () => {
  const dIn = new Date('2026-04-10T10:00:00Z');
  const dOut = new Date('2026-03-01T10:00:00Z');
  const pnl = calculateProfitAndLoss({
    sales: [
      {
        id: 's1',
        businessId: 'b1',
        invoiceNumber: 'INV-1',
        cashierUid: 'u1',
        subtotal: 5000,
        discountAmount: 0,
        taxAmount: 0,
        totalAmount: 5000,
        paidCash: 5000,
        paidBank: 0,
        paidWallet: 0,
        creditAmount: 0,
        paymentMethod: 'cash',
        status: 'completed',
        itemsCount: 2,
        createdAt: dIn,
      },
      {
        id: 's2',
        businessId: 'b1',
        invoiceNumber: 'INV-2',
        cashierUid: 'u1',
        subtotal: 3000,
        discountAmount: 0,
        taxAmount: 0,
        totalAmount: 3000,
        paidCash: 3000,
        paidBank: 0,
        paidWallet: 0,
        creditAmount: 0,
        paymentMethod: 'cash',
        status: 'reversed', // must be excluded
        itemsCount: 1,
        createdAt: dIn,
      },
      {
        id: 's3',
        businessId: 'b1',
        invoiceNumber: 'INV-3',
        cashierUid: 'u1',
        subtotal: 9000,
        discountAmount: 0,
        taxAmount: 0,
        totalAmount: 9000,
        paidCash: 9000,
        paidBank: 0,
        paidWallet: 0,
        creditAmount: 0,
        paymentMethod: 'cash',
        status: 'completed',
        itemsCount: 1,
        createdAt: dOut,
      },
    ],
    saleItems: [
      { id: 'si1', businessId: 'b1', saleId: 's1', productId: 'p1', productName: 'Atta', unit: 'kg', quantity: 2, unitPrice: 2500, purchaseCost: 2100, lineTotal: 5000 },
      { id: 'si2', businessId: 'b1', saleId: 's2', productId: 'p1', productName: 'Atta', unit: 'kg', quantity: 1, unitPrice: 3000, purchaseCost: 2100, lineTotal: 3000 },
      { id: 'si3', businessId: 'b1', saleId: 's3', productId: 'p1', productName: 'Atta', unit: 'kg', quantity: 3, unitPrice: 3000, purchaseCost: 2100, lineTotal: 9000 },
    ],
    expenses: [
      { id: 'e1', businessId: 'b1', category: 'Utilities', title: 'WAPDA', amount: 500, paymentMode: 'cash', date: '2026-04-10', actorUid: 'u1', createdAt: dIn },
      { id: 'e2', businessId: 'b1', category: 'Rent', title: 'Old', amount: 9000, paymentMode: 'cash', date: '2026-03-01', actorUid: 'u1', createdAt: dOut },
    ],
    salaryPayments: [
      { id: 'sp1', businessId: 'b1', employeeId: 'emp1', employeeName: 'Ali', month: '2026-04', type: 'advance', amount: 200, paymentMode: 'cash', actorUid: 'u1', createdAt: dIn },
    ],
    startDateISO: '2026-04-01',
    endDateISO: '2026-04-30',
  });

  assert.equal(pnl.sales.length, 1);
  assert.equal(pnl.activeSaleItems.length, 1);
  assert.equal(pnl.totalRevenue, 5000);
  assert.equal(pnl.cogs, 4200);
  assert.equal(pnl.grossProfit, 800);
  assert.equal(pnl.totalExpenses, 500);
  assert.equal(pnl.netProfitAfterExpenses, 300);
  assert.equal(pnl.netProfitAfterPayroll, 100);
});

runTest('Inventory valuation & Installment lifecycle calculations', () => {
  const val = calculateInventoryValuation(
    [
      { id: 'p1', businessId: 'b1', sku: 'S1', name: 'Milk', categoryId: 'c1', categoryName: 'Dairy', sellingPrice: 220, unit: 'litre', stockQty: 10, minStockLevel: 15, expiryDate: '2026-04-01', isActive: true },
      { id: 'p2', businessId: 'b1', sku: 'S2', name: 'Rice', categoryId: 'c1', categoryName: 'Grains', sellingPrice: 350, unit: 'kg', stockQty: 0, minStockLevel: 5, isActive: true },
    ],
    {
      p1: { id: 'pc1', businessId: 'b1', productId: 'p1', purchaseCost: 190 },
      p2: { id: 'pc2', businessId: 'b1', productId: 'p2', purchaseCost: 300 },
    },
    '2026-04-10',
  );
  assert.equal(val.costValue, 1900);
  assert.equal(val.retailValue, 2200);
  assert.equal(val.lowStock, 1);
  assert.equal(val.outOfStock, 1);
  assert.equal(val.expired, 1);

  const created = calculateInstallmentCreation({
    totalAmount: 60000,
    advancePaid: 12000,
    totalInstallments: 6,
  });
  assert.equal(created.remainingAmount, 48000);
  assert.equal(created.installmentAmount, 8000);
  assert.equal(created.status, 'active');

  assert.throws(
    () => calculateInstallmentCreation({ totalAmount: 10000, advancePaid: 12000, totalInstallments: 2 }),
    /cannot exceed total contract/,
  );

  const paid = calculateInstallmentPaymentUpdate(
    { totalAmount: 60000, totalPaid: 52000, remainingAmount: 8000 },
    8000,
  );
  assert.equal(paid.newRemaining, 0);
  assert.equal(paid.newStatus, 'completed');
});

runTest('Zod validation schemas enforce domain bounds', () => {
  assert.equal(
    productFormSchema.safeParse({
      name: 'Basmati Rice',
      sku: 'SM-001',
      categoryId: 'cat1',
      sellingPrice: 340,
      purchaseCost: 290,
      unit: 'kg',
      stockQty: 50,
      minStockLevel: 10,
    }).success,
    true,
  );
  assert.equal(
    businessSettingsSchema.safeParse({
      name: 'SmartMart',
      slug: 'Invalid Slug!',
      industryType: 'grocery',
      city: 'Lahore',
      deliveryFee: 150,
      freeDeliveryThreshold: 3000,
      taxRatePercent: 5,
      loyaltySpendUnit: 5000,
      loyaltyPointsPerUnit: 200,
    }).success,
    false,
  );
  assert.equal(
    cashbookEntrySchema.safeParse({
      date: '2026-04-10',
      type: 'opening',
      channel: 'cash',
      amount: 0,
      description: 'Zero float',
    }).success,
    true,
  );
  assert.equal(
    dailyClosingSchema.safeParse({
      date: '2026-04-10',
      actualCountedCash: -50,
    }).success,
    false,
  );
  assert.equal(
    employeeFormSchema.safeParse({
      name: 'Bilal',
      phone: '0300-1234567',
      roleTitle: 'Cashier',
      joiningDate: '2026-04-01',
      monthlySalary: 40000,
      perAbsenceDeduction: 1200,
    }).success,
    true,
  );
  assert.equal(
    stockAdjustmentSchema.safeParse({
      productId: 'p1',
      type: 'damaged',
      quantity: 0,
      reason: 'Damaged pack',
    }).success,
    false,
  );
});

runTest('Pakistani WhatsApp phone normalization and order URL builder', () => {
  assert.equal(normalizePakistaniPhone('0300-1234567'), '923001234567');
  assert.equal(normalizePakistaniPhone('+92 321 9876543'), '923219876543');

  const url = buildWhatsAppOrderUrl({
    whatsappNumber: '0300-1234567',
    businessName: 'SmartMart Lahore',
    orderNumber: 'SM-1001',
    customerName: 'Hamza Tariq',
    customerPhone: '03001234567',
    deliveryAddress: 'House 12, Gulberg III',
    city: 'Lahore',
    items: [
      {
        name: 'Basmati Rice',
        quantity: 2,
        unit: 'packet',
        unitPrice: 1850,
        lineTotal: 3700,
      },
    ],
    totalAmount: 3700,
    paymentMethod: 'Cash on Delivery',
  });

  assert.ok(url.startsWith('https://wa.me/923001234567?text='));
  assert.ok(decodeURIComponent(url).includes('Order #: SM-1001'));
  assert.ok(decodeURIComponent(url).includes('Basmati Rice (2 packet × Rs. 1850) = Rs. 3700'));
});

console.log(`ALL ${passed} FINANCIAL & VALIDATION TESTS PASSED.`);
