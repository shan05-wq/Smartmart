import React, { useMemo, useState } from 'react';
import { Edit3, X } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import {
  markAttendance,
  recordSalaryPayment,
  saveEmployee,
  type AdminDataset,
} from '../../services/firestoreService';
import type { AttendanceRecord, Business, Employee, SalaryPayment } from '../../types/domain';
import { calculateEmployeePayroll } from '../../utils/calculations';
import { formatKarachiDateTime, formatPKR, getKarachiDateISO, getKarachiMonthISO } from '../../utils/formatters';
import { employeeFormSchema } from '../../utils/validation';

interface StaffPayrollSectionProps {
  mode: 'employees' | 'attendance' | 'salary';
  business: Business;
  dataset: AdminDataset;
  onRefresh: () => Promise<void>;
}

export const StaffPayrollSection: React.FC<StaffPayrollSectionProps> = ({
  mode,
  business,
  dataset,
  onRefresh,
}) => {
  const { notify } = useStore();
  const todayISO = getKarachiDateISO();
  const currentMonth = getKarachiMonthISO();

  // Employee form (add & edit)
  const [editingEmpId, setEditingEmpId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [roleTitle, setRoleTitle] = useState('Cashier');
  const [joiningDate, setJoiningDate] = useState(todayISO);
  const [monthlySalary, setMonthlySalary] = useState('35000');
  const [perAbsenceDeduction, setPerAbsenceDeduction] = useState('0');
  const [empIsActive, setEmpIsActive] = useState(true);
  const [savingEmp, setSavingEmp] = useState(false);

  // Attendance date
  const [attDate, setAttDate] = useState(todayISO);

  // Salary / Advance form
  const [selectedMonth, setSelectedMonth] = useState(currentMonth);
  const activeEmployees = useMemo(
    () => dataset.employees.filter((emp) => emp.isActive),
    [dataset.employees],
  );
  const inactiveEmployeesCount = dataset.employees.length - activeEmployees.length;

  const [salEmpId, setSalEmpId] = useState(activeEmployees[0]?.id || '');
  const [salType, setSalType] = useState<SalaryPayment['type']>('advance');
  const [salAmount, setSalAmount] = useState('');
  const [salMode, setSalMode] = useState<SalaryPayment['paymentMode']>('cash');
  const [salNotes, setSalNotes] = useState('');
  const [savingSal, setSavingSal] = useState(false);

  const resetEmployeeForm = () => {
    setEditingEmpId(null);
    setName('');
    setPhone('');
    setRoleTitle('Cashier');
    setJoiningDate(todayISO);
    setMonthlySalary('35000');
    setPerAbsenceDeduction('0');
    setEmpIsActive(true);
  };

  const startEditingEmployee = (emp: Employee) => {
    setEditingEmpId(emp.id);
    setName(emp.name);
    setPhone(emp.phone);
    setRoleTitle(emp.roleTitle);
    setJoiningDate(emp.joiningDate);
    setMonthlySalary(String(emp.monthlySalary));
    setPerAbsenceDeduction(String(emp.perAbsenceDeduction));
    setEmpIsActive(emp.isActive);
  };

  const handleSaveEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = employeeFormSchema.safeParse({
      name,
      phone,
      roleTitle,
      joiningDate,
      monthlySalary,
      perAbsenceDeduction,
      isActive: empIsActive,
    });
    if (!parsed.success) {
      notify(parsed.error.issues[0]?.message || 'Check employee details.', 'error');
      return;
    }

    setSavingEmp(true);
    try {
      await saveEmployee(
        business.id,
        {
          name: parsed.data.name,
          phone: parsed.data.phone,
          roleTitle: parsed.data.roleTitle,
          joiningDate: parsed.data.joiningDate,
          monthlySalary: parsed.data.monthlySalary,
          perAbsenceDeduction: parsed.data.perAbsenceDeduction,
          isActive: parsed.data.isActive,
        },
        editingEmpId || undefined,
      );
      notify(editingEmpId ? 'Employee record updated.' : 'Employee added.', 'success');
      resetEmployeeForm();
      await onRefresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to save employee.', 'error');
    } finally {
      setSavingEmp(false);
    }
  };

  const handleToggleEmployeeActive = async (emp: Employee) => {
    try {
      await saveEmployee(
        business.id,
        {
          name: emp.name,
          phone: emp.phone,
          roleTitle: emp.roleTitle,
          joiningDate: emp.joiningDate,
          monthlySalary: emp.monthlySalary,
          perAbsenceDeduction: emp.perAbsenceDeduction,
          isActive: !emp.isActive,
        },
        emp.id,
      );
      notify(`${emp.name} marked ${!emp.isActive ? 'Active' : 'Inactive'}.`, 'success');
      await onRefresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Status update failed.', 'error');
    }
  };

  const handleMarkAttendance = async (
    empId: string,
    empName: string,
    status: AttendanceRecord['status'],
  ) => {
    try {
      await markAttendance({
        businessId: business.id,
        employeeId: empId,
        employeeName: empName,
        date: attDate,
        status,
      });
      notify(`Marked ${empName} as ${status.replace('_', ' ')}`, 'success');
      await onRefresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Attendance update failed.', 'error');
    }
  };

  const handleRecordSalaryTx = async (e: React.FormEvent) => {
    e.preventDefault();
    const emp = activeEmployees.find((x) => x.id === (salEmpId || activeEmployees[0]?.id));
    const amt = Number(salAmount);
    if (!emp || !Number.isFinite(amt) || amt <= 0) {
      notify('Select an active employee and enter amount > 0.', 'error');
      return;
    }
    setSavingSal(true);
    try {
      await recordSalaryPayment({
        businessId: business.id,
        employeeId: emp.id,
        employeeName: emp.name,
        month: selectedMonth,
        type: salType,
        amount: amt,
        paymentMode: salMode,
        notes: salNotes.trim(),
      });
      setSalAmount('');
      setSalNotes('');
      notify('Salary ledger & cashbook updated.', 'success');
      await onRefresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save salary entry.', 'error');
    } finally {
      setSavingSal(false);
    }
  };

  if (mode === 'attendance') {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Staff Attendance</h1>
            {inactiveEmployeesCount > 0 && (
              <p className="text-xs text-slate-500">
                Showing {activeEmployees.length} active staff ({inactiveEmployeesCount} inactive hidden)
              </p>
            )}
          </div>
          <input
            type="date"
            value={attDate}
            onChange={(e) => setAttDate(e.target.value)}
            className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white font-mono"
          />
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-3 px-4 font-semibold">Employee</th>
                <th className="py-3 px-4 font-semibold">Role</th>
                <th className="py-3 px-4 font-semibold">Status ({attDate})</th>
                <th className="py-3 px-4 font-semibold text-right">Mark Attendance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {activeEmployees.map((emp) => {
                const rec = dataset.attendance.find(
                  (a) => a.employeeId === emp.id && a.date === attDate,
                );
                return (
                  <tr key={emp.id}>
                    <td className="py-3 px-4 font-semibold text-slate-900">{emp.name}</td>
                    <td className="py-3 px-4 text-slate-600">{emp.roleTitle}</td>
                    <td className="py-3 px-4 capitalize font-semibold">
                      {rec ? rec.status.replace('_', ' ') : 'Unmarked'}
                    </td>
                    <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                      {(['present', 'absent', 'leave', 'half_day'] as AttendanceRecord['status'][]).map(
                        (st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => void handleMarkAttendance(emp.id, emp.name, st)}
                            className={`px-2.5 py-1 rounded border text-[11px] capitalize ${
                              rec?.status === st
                                ? 'bg-emerald-700 text-white border-emerald-700'
                                : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            {st.replace('_', ' ')}
                          </button>
                        ),
                      )}
                    </td>
                  </tr>
                );
              })}
              {activeEmployees.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-slate-500">
                    No active employees found. Add staff in the Employees module first.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (mode === 'salary') {
    const monthLedger = dataset.salaryPayments.filter((p) => p.month === selectedMonth);

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Salary, Advances & Deductions</h1>
            <p className="text-xs text-slate-500">
              Full absences deduct 1x and half-days deduct 0.5x each employee&apos;s configured per-absence rule · Advances & salary payouts sync to Cashbook
            </p>
          </div>
          <input
            type="month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white font-mono"
          />
        </div>

        <form onSubmit={handleRecordSalaryTx} className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs items-end">
          <div>
            <label className="block font-medium text-slate-700 mb-1">Active Employee</label>
            <select
              value={salEmpId || activeEmployees[0]?.id || ''}
              onChange={(e) => setSalEmpId(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
            >
              {activeEmployees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Entry Type</label>
            <select
              value={salType}
              onChange={(e) => setSalType(e.target.value as SalaryPayment['type'])}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
            >
              <option value="advance">Daily Advance</option>
              <option value="deduction">Manual Deduction</option>
              <option value="salary_payout">Salary Payout</option>
            </select>
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Amount (PKR)</label>
            <input
              type="number"
              required
              min="1"
              value={salAmount}
              onChange={(e) => setSalAmount(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Channel</label>
            <select
              value={salMode}
              onChange={(e) => setSalMode(e.target.value as SalaryPayment['paymentMode'])}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
            >
              <option value="cash">Cash</option>
              <option value="bank_transfer">Bank Transfer</option>
              <option value="easypaisa">Easypaisa</option>
              <option value="jazzcash">JazzCash</option>
            </select>
          </div>
          <button
            type="submit"
            disabled={savingSal || activeEmployees.length === 0}
            className="px-4 py-2 bg-emerald-700 text-white font-semibold rounded-lg disabled:opacity-50"
          >
            {savingSal ? 'Posting...' : 'Record Entry'}
          </button>
          <input
            type="text"
            placeholder="Optional notes"
            value={salNotes}
            onChange={(e) => setSalNotes(e.target.value)}
            className="sm:col-span-2 lg:col-span-5 px-3 py-2 border border-slate-300 rounded-lg"
          />
        </form>

        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-3 px-4 font-semibold">Employee</th>
                <th className="py-3 px-4 font-semibold text-right">Monthly Salary</th>
                <th className="py-3 px-4 font-semibold text-right">Absences ({selectedMonth})</th>
                <th className="py-3 px-4 font-semibold text-right">Half Days</th>
                <th className="py-3 px-4 font-semibold text-right">Deductions</th>
                <th className="py-3 px-4 font-semibold text-right">Advances & Payouts</th>
                <th className="py-3 px-4 font-semibold text-right">Remaining Payable</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {activeEmployees.map((emp) => {
                const payroll = calculateEmployeePayroll({
                  employee: emp,
                  attendance: dataset.attendance,
                  salaryPayments: dataset.salaryPayments,
                  month: selectedMonth,
                });
                return (
                  <tr key={emp.id}>
                    <td className="py-3 px-4 font-semibold text-slate-900">{emp.name}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{formatPKR(emp.monthlySalary)}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{payroll.absences}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{payroll.halfDays}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-rose-700">
                      {formatPKR(payroll.attendanceDeduction + payroll.manualDeductions)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {formatPKR(payroll.advancesAndPayouts)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-emerald-700">
                      {formatPKR(payroll.remainingPayable)}
                    </td>
                  </tr>
                );
              })}
              {activeEmployees.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-500">
                    No active employees available for payroll summary.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-xs font-semibold text-slate-900">
              Salary, Advances & Deductions Ledger ({selectedMonth})
            </h2>
            <span className="text-[11px] font-mono text-slate-500">{monthLedger.length} entries</span>
          </div>
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-3 px-4 font-semibold">Timestamp</th>
                <th className="py-3 px-4 font-semibold">Employee</th>
                <th className="py-3 px-4 font-semibold">Type</th>
                <th className="py-3 px-4 font-semibold">Channel</th>
                <th className="py-3 px-4 font-semibold">Notes</th>
                <th className="py-3 px-4 font-semibold text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {monthLedger.map((tx) => (
                <tr key={tx.id}>
                  <td className="py-3 px-4 text-slate-500 whitespace-nowrap">
                    {formatKarachiDateTime(tx.createdAt)}
                  </td>
                  <td className="py-3 px-4 font-semibold text-slate-900">{tx.employeeName}</td>
                  <td className="py-3 px-4">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-semibold capitalize ${
                        tx.type === 'deduction'
                          ? 'bg-rose-50 text-rose-700'
                          : tx.type === 'advance'
                            ? 'bg-amber-50 text-amber-800'
                            : 'bg-emerald-50 text-emerald-700'
                      }`}
                    >
                      {tx.type.replace('_', ' ')}
                    </span>
                  </td>
                  <td className="py-3 px-4 capitalize text-slate-600">
                    {tx.paymentMode.replace('_', ' ')}
                  </td>
                  <td className="py-3 px-4 text-slate-500">{tx.notes || '—'}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold">
                    {formatPKR(tx.amount)}
                  </td>
                </tr>
              ))}
              {monthLedger.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    No advances, deductions, or salary payouts recorded for {selectedMonth}.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-slate-900">Employees</h1>
      <form onSubmit={handleSaveEmployee} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">
            {editingEmpId ? 'Edit Employee' : 'Add Employee'}
          </h2>
          {editingEmpId && (
            <button
              type="button"
              onClick={resetEmployeeForm}
              className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-900"
            >
              <X className="w-3.5 h-3.5" /> Cancel Edit
            </button>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3 items-end">
          <div>
            <label className="block font-medium text-slate-700 mb-1">Full Name *</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Mobile *</label>
            <input
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Role Title *</label>
            <input
              type="text"
              required
              value={roleTitle}
              onChange={(e) => setRoleTitle(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Joining Date</label>
            <input
              type="date"
              required
              value={joiningDate}
              onChange={(e) => setJoiningDate(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Monthly Salary (PKR)</label>
            <input
              type="number"
              min="0"
              value={monthlySalary}
              onChange={(e) => setMonthlySalary(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Absence Rule (PKR/day)</label>
            <input
              type="number"
              min="0"
              value={perAbsenceDeduction}
              onChange={(e) => setPerAbsenceDeduction(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
            />
          </div>
          <button
            type="submit"
            disabled={savingEmp}
            className="px-4 py-2 bg-emerald-700 text-white font-semibold rounded-lg"
          >
            {savingEmp ? 'Saving...' : editingEmpId ? 'Save Changes' : 'Add Employee'}
          </button>
        </div>
      </form>

      <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
        <table className="w-full text-xs text-left">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
            <tr>
              <th className="py-3 px-4 font-semibold">Name</th>
              <th className="py-3 px-4 font-semibold">Mobile</th>
              <th className="py-3 px-4 font-semibold">Role</th>
              <th className="py-3 px-4 font-semibold">Joined</th>
              <th className="py-3 px-4 font-semibold text-right">Monthly Salary</th>
              <th className="py-3 px-4 font-semibold text-right">Absence Deduction</th>
              <th className="py-3 px-4 font-semibold">Status</th>
              <th className="py-3 px-4 font-semibold text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {dataset.employees.map((emp) => (
              <tr key={emp.id} className={emp.isActive ? '' : 'opacity-60 bg-slate-50/60'}>
                <td className="py-3 px-4 font-semibold text-slate-900">{emp.name}</td>
                <td className="py-3 px-4 font-mono">{emp.phone}</td>
                <td className="py-3 px-4">{emp.roleTitle}</td>
                <td className="py-3 px-4 font-mono text-slate-500">{emp.joiningDate}</td>
                <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold">
                  {formatPKR(emp.monthlySalary)}
                </td>
                <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600">
                  {formatPKR(emp.perAbsenceDeduction)}
                </td>
                <td className="py-3 px-4">
                  <button
                    type="button"
                    onClick={() => void handleToggleEmployeeActive(emp)}
                    className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                      emp.isActive
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {emp.isActive ? 'Active' : 'Inactive'}
                  </button>
                </td>
                <td className="py-3 px-4 text-right">
                  <button
                    type="button"
                    onClick={() => startEditingEmployee(emp)}
                    className="inline-flex items-center gap-1 text-emerald-700 font-semibold hover:underline"
                  >
                    <Edit3 className="w-3.5 h-3.5" /> Edit
                  </button>
                </td>
              </tr>
            ))}
            {dataset.employees.length === 0 && (
              <tr>
                <td colSpan={8} className="py-8 text-center text-slate-500">
                  No employees added yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
