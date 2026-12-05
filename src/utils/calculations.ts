import type {
  AttendanceRecord,
  CashbookEntry,
  Customer,
  DailyClosing,
  Employee,
  Expense,
  Installment,
  Product,
  ProductCost,
  SalaryPayment,
  Sale,
  SaleItem,
  SalePaymentMethod,
  Supplier,
} from '../types/domain';
import { getKarachiDateISO, toJsDate } from './formatters';

export function roundPKR(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Number(value.toFixed(2));
}

export function roundQty(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Number(value.toFixed(3));
}

export interface PosCalculationInput {
  items: { quantity: number; unitPrice: number }[];
  discountAmount: number;
  redeemPointsRequested: number;
  availableLoyaltyPoints: number;
  hasCustomer: boolean;
  taxRatePercent: number;
  loyaltySpendUnit: number;
  loyaltyPointsPerUnit: number;
}

export interface PosCalculationResult {
  subtotal: number;
  manualDiscount: number;
  actualPointsRedeemed: number;
  effectiveDiscount: number;
  taxableAmount: number;
  taxAmount: number;
  grandTotal: number;
  loyaltyPointsEarned: number;
}

/**
 * Computes POS subtotal, capped discounts, loyalty point redemption (1 pt = Rs. 1),
 * tax, grand total, and earned loyalty points.
 */
export function calculatePosTotals(input: PosCalculationInput): PosCalculationResult {
  const subtotal = roundPKR(
    input.items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0),
  );
  const manualDiscount = Math.min(subtotal, Math.max(0, roundPKR(input.discountAmount)));
  const maxRedeemByBill = Math.max(0, roundPKR(subtotal - manualDiscount));
  const eligiblePoints = input.hasCustomer
    ? Math.max(0, Math.floor(input.availableLoyaltyPoints))
    : 0;
  const actualPointsRedeemed = Math.min(
    Math.max(0, Math.floor(input.redeemPointsRequested)),
    eligiblePoints,
    Math.floor(maxRedeemByBill),
  );
  const effectiveDiscount = Math.min(subtotal, roundPKR(manualDiscount + actualPointsRedeemed));
  const taxableAmount = Math.max(0, roundPKR(subtotal - effectiveDiscount));
  const safeTaxRate = Math.min(100, Math.max(0, input.taxRatePercent || 0));
  const taxAmount = roundPKR((taxableAmount * safeTaxRate) / 100);
  const grandTotal = Math.max(0, roundPKR(taxableAmount + taxAmount));

  let loyaltyPointsEarned = 0;
  if (
    input.hasCustomer &&
    input.loyaltySpendUnit > 0 &&
    input.loyaltyPointsPerUnit > 0 &&
    grandTotal > 0
  ) {
    loyaltyPointsEarned =
      Math.floor(grandTotal / input.loyaltySpendUnit) * input.loyaltyPointsPerUnit;
  }

  return {
    subtotal,
    manualDiscount,
    actualPointsRedeemed,
    effectiveDiscount,
    taxableAmount,
    taxAmount,
    grandTotal,
    loyaltyPointsEarned,
  };
}

export interface PosPaymentResolution {
  paidCash: number;
  paidBank: number;
  paidWallet: number;
  creditAmount: number;
  amountPaid: number;
  changeReturned: number;
}

export function resolveAndValidatePosPayments(params: {
  paymentMethod: SalePaymentMethod;
  grandTotal: number;
  paidCash?: number;
  paidBank?: number;
  paidWallet?: number;
  creditAmount?: number;
  cashTendered?: number;
  hasCustomer: boolean;
}): PosPaymentResolution {
  const grandTotal = Math.max(0, roundPKR(params.grandTotal));
  let paidCash = 0;
  let paidBank = 0;
  let paidWallet = 0;
  let creditAmount = 0;
  let changeReturned = 0;

  if (params.paymentMethod === 'cash') {
    paidCash = grandTotal;
    if (params.cashTendered !== undefined && params.cashTendered > 0) {
      if (params.cashTendered + 0.01 < grandTotal) {
        throw new Error(
          `Cash tendered (Rs. ${params.cashTendered}) is less than Grand Total (Rs. ${grandTotal}).`,
        );
      }
      changeReturned = Math.max(0, roundPKR(params.cashTendered - grandTotal));
    }
  } else if (params.paymentMethod === 'bank_transfer') {
    paidBank = grandTotal;
  } else if (params.paymentMethod === 'easypaisa' || params.paymentMethod === 'jazzcash') {
    paidWallet = grandTotal;
  } else if (params.paymentMethod === 'credit') {
    creditAmount = grandTotal;
  } else {
    paidCash = Math.max(0, roundPKR(params.paidCash ?? 0));
    paidBank = Math.max(0, roundPKR(params.paidBank ?? 0));
    paidWallet = Math.max(0, roundPKR(params.paidWallet ?? 0));
    creditAmount = Math.max(0, roundPKR(params.creditAmount ?? 0));
  }

  if (creditAmount > 0 && !params.hasCustomer) {
    throw new Error('Select a customer account to record Khata credit.');
  }

  const totalSettled = roundPKR(paidCash + paidBank + paidWallet + creditAmount);
  if (Math.abs(totalSettled - grandTotal) > 0.5) {
    throw new Error(
      `Payment + Credit (Rs. ${totalSettled}) must match Grand Total (Rs. ${grandTotal}).`,
    );
  }

  const amountPaid = roundPKR(paidCash + paidBank + paidWallet);
  return {
    paidCash,
    paidBank,
    paidWallet,
    creditAmount,
    amountPaid,
    changeReturned,
  };
}

export function calculateCustomerKhataSaleUpdate(
  customer: Pick<Customer, 'totalPurchases' | 'totalPaid' | 'outstandingBalance' | 'loyaltyPoints'>,
  sale: {
    totalAmount: number;
    amountPaid: number;
    creditAmount: number;
    loyaltyPointsEarned: number;
    loyaltyPointsRedeemed: number;
  },
) {
  const newPurchases = roundPKR(customer.totalPurchases + sale.totalAmount);
  const newPaid = roundPKR(customer.totalPaid + sale.amountPaid);
  const newBalance = roundPKR(customer.outstandingBalance + sale.creditAmount);
  const newPoints = Math.max(
    0,
    Math.floor(customer.loyaltyPoints + sale.loyaltyPointsEarned - sale.loyaltyPointsRedeemed),
  );
  return { newPurchases, newPaid, newBalance, newPoints };
}

export function calculateCustomerKhataCollection(
  customer: Pick<Customer, 'totalPurchases' | 'totalPaid' | 'outstandingBalance'>,
  paymentAmount: number,
) {
  if (!Number.isFinite(paymentAmount) || paymentAmount <= 0) {
    throw new Error('Payment amount must be greater than 0.');
  }
  if (customer.outstandingBalance <= 0) {
    throw new Error('This customer has no outstanding Khata balance.');
  }
  if (paymentAmount - customer.outstandingBalance > 0.01) {
    throw new Error(
      `Payment (Rs. ${roundPKR(paymentAmount)}) exceeds outstanding Khata balance (Rs. ${roundPKR(customer.outstandingBalance)}).`,
    );
  }
  const applied = Math.min(roundPKR(paymentAmount), roundPKR(customer.outstandingBalance));
  const newPaid = roundPKR(customer.totalPaid + applied);
  const newBalance = Math.max(0, roundPKR(customer.outstandingBalance - applied));
  return { applied, newPaid, newBalance };
}

export function calculateSupplierPurchaseUpdate(
  supplier: Pick<Supplier, 'totalPurchases' | 'totalPaid' | 'outstandingPayable'>,
  purchase: { quantity: number; unitCost: number; paidAmount: number },
) {
  if (!Number.isFinite(purchase.quantity) || purchase.quantity <= 0) {
    throw new Error('Purchase quantity must be greater than 0.');
  }
  if (!Number.isFinite(purchase.unitCost) || purchase.unitCost < 0) {
    throw new Error('Unit cost cannot be negative.');
  }
  if (!Number.isFinite(purchase.paidAmount) || purchase.paidAmount < 0) {
    throw new Error('Paid amount cannot be negative.');
  }
  const totalAmount = roundPKR(purchase.quantity * purchase.unitCost);
  if (purchase.paidAmount - totalAmount > 0.01) {
    throw new Error(
      `Paid amount (Rs. ${roundPKR(purchase.paidAmount)}) cannot exceed bill total (Rs. ${totalAmount}).`,
    );
  }
  const paidAmount = roundPKR(purchase.paidAmount);
  const balanceAfterBill = roundPKR(supplier.outstandingPayable + totalAmount);
  const newTotalPurchases = roundPKR(supplier.totalPurchases + totalAmount);
  const newTotalPaid = roundPKR(supplier.totalPaid + paidAmount);
  const newPayable = Math.max(0, roundPKR(newTotalPurchases - newTotalPaid));
  return {
    totalAmount,
    paidAmount,
    balanceAfterBill,
    newTotalPurchases,
    newTotalPaid,
    newPayable,
  };
}

export function calculateSupplierPaymentUpdate(
  supplier: Pick<Supplier, 'totalPurchases' | 'totalPaid' | 'outstandingPayable'>,
  paymentAmount: number,
) {
  if (!Number.isFinite(paymentAmount) || paymentAmount <= 0) {
    throw new Error('Supplier payment must be greater than 0.');
  }
  if (supplier.outstandingPayable <= 0) {
    throw new Error('This supplier has no outstanding payable balance.');
  }
  if (paymentAmount - supplier.outstandingPayable > 0.01) {
    throw new Error(
      `Payment (Rs. ${roundPKR(paymentAmount)}) exceeds supplier payable (Rs. ${roundPKR(supplier.outstandingPayable)}).`,
    );
  }
  const applied = Math.min(roundPKR(paymentAmount), roundPKR(supplier.outstandingPayable));
  const newPaid = roundPKR(supplier.totalPaid + applied);
  const newPayable = Math.max(0, roundPKR(supplier.totalPurchases - newPaid));
  return { applied, newPaid, newPayable };
}

export interface CashbookDailySummary {
  openingCash: number;
  totalCashIn: number;
  totalCashOut: number;
  expectedClosingCash: number;
  bankNet: number;
  easypaisaNet: number;
  jazzcashNet: number;
}

export function calculateCashbookDailySummary(
  entries: CashbookEntry[],
  targetDate: string,
): CashbookDailySummary {
  let openingCash = 0;
  let totalCashIn = 0;
  let totalCashOut = 0;
  let bankNet = 0;
  let easypaisaNet = 0;
  let jazzcashNet = 0;

  entries
    .filter((e) => e.date === targetDate)
    .forEach((e) => {
      if (e.channel === 'cash') {
        if (e.type === 'opening') openingCash += e.amount;
        else if (e.direction === 'in') totalCashIn += e.amount;
        else totalCashOut += e.amount;
      } else if (e.channel === 'bank') {
        bankNet += e.direction === 'in' ? e.amount : -e.amount;
      } else if (e.channel === 'easypaisa') {
        easypaisaNet += e.direction === 'in' ? e.amount : -e.amount;
      } else if (e.channel === 'jazzcash') {
        jazzcashNet += e.direction === 'in' ? e.amount : -e.amount;
      }
    });

  const expectedClosingCash = roundPKR(openingCash + totalCashIn - totalCashOut);
  return {
    openingCash: roundPKR(openingCash),
    totalCashIn: roundPKR(totalCashIn),
    totalCashOut: roundPKR(totalCashOut),
    expectedClosingCash,
    bankNet: roundPKR(bankNet),
    easypaisaNet: roundPKR(easypaisaNet),
    jazzcashNet: roundPKR(jazzcashNet),
  };
}

export function calculateDailyClosingVariance(
  expectedClosingCash: number,
  actualCountedCash: number,
): { difference: number; status: DailyClosing['status'] } {
  if (!Number.isFinite(actualCountedCash) || actualCountedCash < 0) {
    throw new Error('Actual counted cash must be zero or positive.');
  }
  const difference = roundPKR(actualCountedCash - expectedClosingCash);
  const status: DailyClosing['status'] =
    Math.abs(difference) < 0.01 ? 'balanced' : difference > 0 ? 'surplus' : 'shortage';
  return { difference, status };
}

export function calculateInventoryValuation(
  products: Product[],
  productCosts: Record<string, ProductCost>,
  todayISO: string,
) {
  let costValue = 0;
  let retailValue = 0;
  let lowStock = 0;
  let outOfStock = 0;
  let expired = 0;

  products.forEach((p) => {
    const cost = productCosts[p.id]?.purchaseCost ?? 0;
    costValue += p.stockQty * cost;
    retailValue += p.stockQty * p.sellingPrice;
    if (p.stockQty <= 0) outOfStock++;
    else if (p.stockQty <= p.minStockLevel) lowStock++;
    if (p.expiryDate && p.expiryDate < todayISO) expired++;
  });

  return {
    costValue: roundPKR(costValue),
    retailValue: roundPKR(retailValue),
    lowStock,
    outOfStock,
    expired,
  };
}

export interface EmployeePayrollSummary {
  absences: number;
  halfDays: number;
  attendanceDeduction: number;
  manualDeductions: number;
  advances: number;
  salaryPayouts: number;
  advancesAndPayouts: number;
  remainingPayable: number;
}

export function calculateEmployeePayroll(params: {
  employee: Pick<Employee, 'id' | 'monthlySalary' | 'perAbsenceDeduction'>;
  attendance: AttendanceRecord[];
  salaryPayments: SalaryPayment[];
  month: string;
}): EmployeePayrollSummary {
  const monthAttendance = params.attendance.filter(
    (a) => a.employeeId === params.employee.id && a.date.startsWith(params.month),
  );
  const absences = monthAttendance.filter((a) => a.status === 'absent').length;
  const halfDays = monthAttendance.filter((a) => a.status === 'half_day').length;
  const attendanceDeduction = roundPKR(
    (absences + halfDays * 0.5) * (params.employee.perAbsenceDeduction || 0),
  );

  const monthTx = params.salaryPayments.filter(
    (p) => p.employeeId === params.employee.id && p.month === params.month,
  );
  const manualDeductions = roundPKR(
    monthTx.filter((p) => p.type === 'deduction').reduce((sum, p) => sum + p.amount, 0),
  );
  const advances = roundPKR(
    monthTx.filter((p) => p.type === 'advance').reduce((sum, p) => sum + p.amount, 0),
  );
  const salaryPayouts = roundPKR(
    monthTx.filter((p) => p.type === 'salary_payout').reduce((sum, p) => sum + p.amount, 0),
  );
  const advancesAndPayouts = roundPKR(advances + salaryPayouts);
  const remainingPayable = Math.max(
    0,
    roundPKR(
      params.employee.monthlySalary -
        attendanceDeduction -
        manualDeductions -
        advancesAndPayouts,
    ),
  );

  return {
    absences,
    halfDays,
    attendanceDeduction,
    manualDeductions,
    advances,
    salaryPayouts,
    advancesAndPayouts,
    remainingPayable,
  };
}

export function calculateProfitAndLoss(params: {
  sales: Sale[];
  saleItems: SaleItem[];
  expenses: Expense[];
  salaryPayments: SalaryPayment[];
  startDateISO: string;
  endDateISO: string;
}) {
  const inRange = (ts: unknown, explicitDate?: string): boolean => {
    const iso =
      explicitDate ||
      (() => {
        const d = toJsDate(ts);
        return d ? getKarachiDateISO(d) : '';
      })();
    if (!iso) return false;
    return iso >= params.startDateISO && iso <= params.endDateISO;
  };

  const completedSales = params.sales.filter(
    (s) => s.status === 'completed' && inRange(s.createdAt),
  );
  const completedSaleIds = new Set(completedSales.map((s) => s.id));

  const totalRevenue = roundPKR(completedSales.reduce((a, s) => a + s.totalAmount, 0));
  const totalDiscounts = roundPKR(completedSales.reduce((a, s) => a + s.discountAmount, 0));
  const totalCredit = roundPKR(completedSales.reduce((a, s) => a + s.creditAmount, 0));
  const totalCashCollected = roundPKR(
    completedSales.reduce((a, s) => a + s.paidCash + s.paidBank + s.paidWallet, 0),
  );

  const activeSaleItems = params.saleItems.filter((item) => completedSaleIds.has(item.saleId));
  const cogs = roundPKR(
    activeSaleItems.reduce((a, item) => a + item.purchaseCost * item.quantity, 0),
  );
  const grossProfit = roundPKR(totalRevenue - cogs);

  const filteredExpenses = params.expenses.filter((e) => inRange(e.createdAt, e.date));
  const totalExpenses = roundPKR(filteredExpenses.reduce((a, e) => a + e.amount, 0));

  const filteredPayroll = params.salaryPayments.filter(
    (p) => p.type !== 'deduction' && inRange(p.createdAt),
  );
  const salaryOut = roundPKR(filteredPayroll.reduce((a, p) => a + p.amount, 0));

  const netProfitAfterExpenses = roundPKR(grossProfit - totalExpenses);
  const netProfitAfterPayroll = roundPKR(grossProfit - totalExpenses - salaryOut);

  return {
    sales: completedSales,
    activeSaleItems,
    filteredExpenses,
    totalRevenue,
    totalDiscounts,
    totalCredit,
    totalCashCollected,
    cogs,
    grossProfit,
    totalExpenses,
    salaryOut,
    netProfitAfterExpenses,
    netProfitAfterPayroll,
  };
}

export function calculateInstallmentCreation(params: {
  totalAmount: number;
  advancePaid: number;
  totalInstallments: number;
}): { remainingAmount: number; installmentAmount: number; status: Installment['status'] } {
  if (!Number.isFinite(params.totalAmount) || params.totalAmount <= 0) {
    throw new Error('Installment total amount must be greater than 0.');
  }
  if (!Number.isFinite(params.advancePaid) || params.advancePaid < 0) {
    throw new Error('Advance paid cannot be negative.');
  }
  if (params.advancePaid - params.totalAmount > 0.01) {
    throw new Error('Advance paid cannot exceed total contract amount.');
  }
  const count = Math.max(1, Math.floor(params.totalInstallments));
  const remainingAmount = Math.max(0, roundPKR(params.totalAmount - params.advancePaid));
  const installmentAmount = Math.max(1, roundPKR(remainingAmount / count));
  const status: Installment['status'] = remainingAmount <= 0 ? 'completed' : 'active';
  return { remainingAmount, installmentAmount, status };
}

export function calculateInstallmentPaymentUpdate(
  installment: Pick<Installment, 'totalAmount' | 'totalPaid' | 'remainingAmount'>,
  paymentAmount: number,
) {
  if (!Number.isFinite(paymentAmount) || paymentAmount <= 0) {
    throw new Error('Installment payment must be greater than 0.');
  }
  if (installment.remainingAmount <= 0) {
    throw new Error('This installment contract is already completed.');
  }
  if (paymentAmount - installment.remainingAmount > 0.01) {
    throw new Error(
      `Payment (Rs. ${roundPKR(paymentAmount)}) exceeds remaining balance (Rs. ${roundPKR(installment.remainingAmount)}).`,
    );
  }
  const applied = Math.min(roundPKR(paymentAmount), roundPKR(installment.remainingAmount));
  const newPaid = roundPKR(installment.totalPaid + applied);
  const newRemaining = Math.max(0, roundPKR(installment.totalAmount - newPaid));
  const newStatus: Installment['status'] = newRemaining <= 0 ? 'completed' : 'active';
  return { applied, newPaid, newRemaining, newStatus };
}
