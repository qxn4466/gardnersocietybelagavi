import axios from 'axios';
import type {
  LoginSession,
  OfficeMaster,
  TransactionType,
  Transaction,
  TransactionCreate,
  CashBookRow,
  LedgerRow,
  LedgerEntry,
  AccountMaster,
} from '../types';

const getApiBaseUrl = (): string => {
  const envUrl = import.meta.env.VITE_API_BASE_URL;
  if (envUrl && typeof envUrl === 'string' && envUrl.trim() !== '' && envUrl.startsWith('http')) {
    let url = envUrl.trim().replace(/\/+$/, '');
    if (!url.endsWith('/api')) url += '/api';
    return url;
  }
  if (typeof window !== 'undefined') {
    return '/api';
  }
  return 'http://localhost:8002/api';
};

const BASE_URL = getApiBaseUrl();

export const API_ORIGIN = BASE_URL.replace(/\/api\/?$/, '');

export const getFileUrl = (path?: string | null): string => {
  if (!path) return '';
  if (
    path.startsWith('http://') ||
    path.startsWith('https://') ||
    path.startsWith('data:') ||
    path.startsWith('blob:')
  ) {
    return path;
  }
  return `${API_ORIGIN}${path.startsWith('/') ? '' : '/'}${path}`;
};

const api = axios.create({ baseURL: BASE_URL });

// ─── Auth ───────────────────────────────────────────────────────────────────
export function getSavedSession(): LoginSession | null {
  try {
    const session = JSON.parse(sessionStorage.getItem('user') || 'null') as LoginSession | null;
    return session?.access_token && Date.parse(session.expires_at) > Date.now() ? session : null;
  } catch {
    return null;
  }
}

api.interceptors.request.use(config => {
  const session = getSavedSession();
  if (session && config.url !== '/auth/login' && !config.headers.has('Authorization')) {
    config.headers.set('Authorization', `Bearer ${session.access_token}`);
  }
  return config;
});

api.interceptors.response.use(response => response, error => {
  const session = getSavedSession();
  const requestToken = error.config?.headers?.get('Authorization');
  if (error.response?.status === 401 && error.config?.url !== '/auth/login' && error.config?.url !== '/auth/logout'
    && (!session || requestToken === `Bearer ${session.access_token}`)) {
    window.dispatchEvent(new Event('session-expired'));
  }
  return Promise.reject(error);
});

export const loginUser = (username: string, password: string): Promise<LoginSession> =>
  api.post('/auth/login', { username, password }).then(r => r.data);

export const logoutUser = (token: string): Promise<void> =>
  api.post('/auth/logout', null, { headers: { Authorization: `Bearer ${token}` } }).then(() => undefined);

// ─── Masters ────────────────────────────────────────────────────────────────
export const fetchOffice = (): Promise<OfficeMaster> =>
  api.get('/masters/office').then(r => r.data);

export const fetchTransactionTypes = (): Promise<TransactionType[]> =>
  api.get('/masters/transaction-types').then(r => r.data);

// Create a new Transaction Type / Account Head (persisted, appears in dropdowns after refresh)
export const createTransactionType = (payload: { name: string; entry_type?: string }): Promise<TransactionType> =>
  api.post('/masters/transaction-types', payload).then(r => r.data);

export const fetchAccounts = (): Promise<AccountMaster[]> =>
  api.get('/masters/accounts').then(r => r.data);

// ─── Transactions ────────────────────────────────────────────────────────────
export const fetchNextMemo = (date?: string): Promise<{ cash_memo_no: string }> =>
  api.get('/transactions/next-memo', { params: { txn_date: date } }).then(r => r.data);

export const reserveTransactionReference = (date: string, entryNature: 'CREDIT' | 'DEBIT'): Promise<{ reference_no: string; draft_id: number | null }> =>
  api.post('/transactions/reference/reserve', { txn_date: date, entry_nature: entryNature }).then(r => r.data);

export const releaseTransactionReference = (number: string, entryNature: 'CREDIT' | 'DEBIT', draftId: number): Promise<{ released: boolean }> =>
  api.post('/transactions/reference/release', { number, entry_nature: entryNature, draft_id: draftId }).then(r => r.data);

// Upload an attachment for a Credit/Debit transaction entry
export const uploadTransactionAttachment = (file: File): Promise<{ filename: string; filepath: string; original_name?: string }> => {
  const formData = new FormData();
  formData.append('file', file);
  return api.post('/transactions/upload', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  }).then(r => r.data);
};

export const createTransaction = (payload: TransactionCreate): Promise<Transaction> =>
  api.post('/transactions/', payload).then(r => r.data);

export const updateTransaction = (id: number, payload: TransactionCreate): Promise<Transaction> =>
  api.put(`/transactions/${id}`, payload).then(r => r.data);

export const fetchDrafts = (): Promise<Transaction[]> =>
  api.get('/transactions/drafts').then(r => r.data);

export const fetchTransactions = (
  startDate?: string,
  endDate?: string,
  transactionTypeId?: number,
  status?: string,
  customerId?: string
): Promise<Transaction[]> =>
  api.get('/transactions/', {
    params: {
      start_date: startDate,
      end_date: endDate,
      transaction_type_id: transactionTypeId,
      status: status,
      customer_id: customerId,
    },
  }).then(r => r.data);

export const fetchTransaction = (id: number): Promise<Transaction> =>
  api.get(`/transactions/${id}`).then(r => r.data);

export const deleteTransaction = (id: number): Promise<void> =>
  api.delete(`/transactions/${id}`).then(r => r.data);

export const seedJuneTestData = (): Promise<{ inserted: number; skipped: number }> =>
  api.post('/transactions/seed-june-test-data').then(r => r.data);

export const clearJuneTestData = (): Promise<{ deleted: number }> =>
  api.delete('/transactions/clear-june-test-data').then(r => r.data);

// ─── Cash Book / Credit Book / Debit Book ─────────────────────────────────────
export const fetchCashBook = (startDate?: string, endDate?: string, bookType?: string): Promise<CashBookRow[]> =>
  api.get('/cashbook/', { params: { start_date: startDate, end_date: endDate, book_type: bookType } }).then(r => r.data);

// ─── Ledger ──────────────────────────────────────────────────────────────────
export const fetchLedger = (month?: number, year?: number, account?: string, fromDate?: string, toDate?: string): Promise<LedgerRow[]> =>
  api.get('/ledger/', { params: { month, year, account, from_date: fromDate, to_date: toDate } }).then(r => r.data);

// ─── Customers / Savings Accounts ─────────────────────────────────────────────
export const fetchNextCustomerId = (): Promise<{ customer_id: string }> =>
  api.get('/customers/next-id').then(r => r.data);

export const fetchCustomers = (query?: string): Promise<import('../types').Customer[]> =>
  api.get('/customers/', { params: { q: query } }).then(r => r.data);

export const fetchCustomer = (id: string): Promise<import('../types').Customer> =>
  api.get(`/customers/${id}`).then(r => r.data);

export const createCustomer = (payload: import('../types').CustomerCreate): Promise<import('../types').Customer> =>
  api.post('/customers/', payload).then(r => r.data);

export const updateCustomer = (id: number, payload: import('../types').CustomerCreate): Promise<import('../types').Customer> =>
  api.put(`/customers/${id}`, payload).then(r => r.data);

export const updateCustomerDocument = (id: number, docType: string, path: string | null): Promise<import('../types').Customer> =>
  api.patch(`/customers/${id}/documents/${docType}`, { path }).then(r => r.data);

export const uploadCustomerDocument = (file: File, docType: string): Promise<{ filename: string; filepath: string }> => {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('doc_type', docType);
  return api.post('/customers/upload', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  }).then(r => r.data);
};

// ─── Translations ─────────────────────────────────────────────────────────────
const translationCache: Record<string, string> = {};

/**
 * Smart translate single text string.
 */
export const translateText = async (
  text: string,
  targetLang = 'mar_Deva',
): Promise<{ source_text: string; translated_text: string; from_cache: boolean }> => {
  const trimmed = text ? text.trim() : '';
  if (!trimmed) {
    return { source_text: '', translated_text: '', from_cache: true };
  }

  const isHttps = typeof window !== 'undefined' && window.location.protocol === 'https:';

  if (!isHttps) {
    // Attempt 1: Direct public microservice endpoint
    try {
      const directRes = await axios.post(
        'http://62.84.187.81:8001/translate',
        { text: trimmed, target_lang: targetLang },
        { headers: { 'Content-Type': 'application/json' }, timeout: 5000 }
      );
      if (directRes.data) {
        const translated =
          typeof directRes.data === 'string'
            ? directRes.data
            : directRes.data.translated_text || directRes.data.translation || directRes.data.output || trimmed;
        if (translated && translated !== trimmed) {
          return { source_text: trimmed, translated_text: translated, from_cache: false };
        }
      }
    } catch {
      // Proceed to Attempt 2
    }
  }

  // Attempt 2: Backend API /api/translations/translate (HTTPS compatible)
  try {
    const res = await api.post('/translations/translate', { text: trimmed, target_lang: targetLang });
    if (res.data && res.data.translated_text && res.data.translated_text.trim() !== trimmed) {
      return res.data;
    }
  } catch {
    // Proceed to Attempt 3
  }

  // Attempt 3: Local fallback
  const host = typeof window !== 'undefined' && window.location && window.location.hostname ? window.location.hostname : 'localhost';
  try {
    const hostRes = await axios.post(
      `http://${host}:8001/translate`,
      { text: trimmed, target_lang: targetLang },
      { headers: { 'Content-Type': 'application/json' }, timeout: 4000 }
    );
    if (hostRes.data) {
      const translated =
        typeof hostRes.data === 'string'
          ? hostRes.data
          : hostRes.data.translated_text || hostRes.data.translation || hostRes.data.output || trimmed;
      if (translated && translated !== trimmed) {
        return { source_text: trimmed, translated_text: translated, from_cache: false };
      }
    }
  } catch {
    // Suppress error
  }

  return { source_text: trimmed, translated_text: trimmed, from_cache: false };
};

/**
 * Batch translate multiple texts. Returns a map of { original: translated }.
 */
export const translateBatch = async (
  texts: string[],
  targetLang = 'mar_Deva',
): Promise<Record<string, string>> => {
  const result: Record<string, string> = {};
  const missing: string[] = [];

  for (const t of texts) {
    const trimmed = t ? t.trim() : '';
    if (!trimmed) continue;
    const cacheKey = `${trimmed}_${targetLang}`;
    if (translationCache[cacheKey]) {
      result[trimmed] = translationCache[cacheKey];
    } else {
      missing.push(trimmed);
    }
  }

  if (missing.length === 0) return result;

  try {
    const res = await api.post('/translations/translate-batch', { texts: missing, target_lang: targetLang });
    if (res.data && res.data.translations) {
      Object.assign(result, res.data.translations);
      Object.entries(res.data.translations).forEach(([src, trans]) => {
        translationCache[`${src}_${targetLang}`] = trans as string;
      });
      return result;
    }
  } catch {
    // Fall back to individual translateText calls
  }

  await Promise.all(
    missing.map(m =>
      translateText(m, targetLang).then(r => {
        result[m] = r.translated_text;
      })
    )
  );

  return result;
};

// ─── Cashier API ─────────────────────────────────────────────────────────────

// Auto-number generators
export const fetchNextPaymentVoucherNo = (date?: string): Promise<{ voucher_no: string }> =>
  api.get('/cashier/next-payment-voucher-no', { params: { v_date: date } }).then(r => r.data);

export const fetchNextReceiptBillNo = (date?: string): Promise<{ bill_no: string }> =>
  api.get('/cashier/next-receipt-bill-no', { params: { v_date: date } }).then(r => r.data);

export const fetchNextRentInvoiceNo = (date?: string): Promise<{ invoice_no: string }> =>
  api.get('/cashier/next-rent-invoice-no', { params: { v_date: date } }).then(r => r.data);

// Payment Vouchers
export const fetchPaymentVouchers = (startDate?: string, endDate?: string): Promise<import('../types').CashPaymentVoucher[]> =>
  api.get('/cashier/payment-vouchers', { params: { start_date: startDate, end_date: endDate } }).then(r => r.data);

export const createPaymentVoucher = (payload: import('../types').CashPaymentVoucherCreate): Promise<import('../types').CashPaymentVoucher> =>
  api.post('/cashier/payment-vouchers', payload).then(r => r.data);

export const updatePaymentVoucher = (id: number, payload: import('../types').CashPaymentVoucherCreate): Promise<import('../types').CashPaymentVoucher> =>
  api.put(`/cashier/payment-vouchers/${id}`, payload).then(r => r.data);

export const deletePaymentVoucher = (id: number): Promise<void> =>
  api.delete(`/cashier/payment-vouchers/${id}`).then(r => r.data);

// Receipt Vouchers
export const fetchReceiptVouchers = (startDate?: string, endDate?: string): Promise<import('../types').CashReceiptVoucher[]> =>
  api.get('/cashier/receipt-vouchers', { params: { start_date: startDate, end_date: endDate } }).then(r => r.data);

export const createReceiptVoucher = (payload: import('../types').CashReceiptVoucherCreate): Promise<import('../types').CashReceiptVoucher> =>
  api.post('/cashier/receipt-vouchers', payload).then(r => r.data);

export const updateReceiptVoucher = (id: number, payload: import('../types').CashReceiptVoucherCreate): Promise<import('../types').CashReceiptVoucher> =>
  api.put(`/cashier/receipt-vouchers/${id}`, payload).then(r => r.data);

export const deleteReceiptVoucher = (id: number): Promise<void> =>
  api.delete(`/cashier/receipt-vouchers/${id}`).then(r => r.data);

// Rent Bills
export const fetchRentBills = (startDate?: string, endDate?: string): Promise<import('../types').RentBill[]> =>
  api.get('/cashier/rent-bills', { params: { start_date: startDate, end_date: endDate } }).then(r => r.data);

export const createRentBill = (payload: import('../types').RentBillCreate): Promise<import('../types').RentBill> =>
  api.post('/cashier/rent-bills', payload).then(r => r.data);

export const updateRentBill = (id: number, payload: import('../types').RentBillCreate): Promise<import('../types').RentBill> =>
  api.put(`/cashier/rent-bills/${id}`, payload).then(r => r.data);

export const deleteRentBill = (id: number): Promise<void> =>
  api.delete(`/cashier/rent-bills/${id}`).then(r => r.data);

// Cash Scroll Book
export const fetchCashScrollEntries = (startDate?: string, endDate?: string): Promise<import('../types').CashScrollBookEntry[]> =>
  api.get('/cashier/cash-scroll-entries', { params: { start_date: startDate, end_date: endDate } }).then(r => r.data);

export const fetchCashScrollRegister = (startDate: string, endDate: string, accountId?: number): Promise<import('../types').CashScrollRegister> =>
  api.get('/cashier/cash-scroll-register', { params: { start_date: startDate, end_date: endDate, account_id: accountId } }).then(r => r.data);

export const saveCashScrollOpeningBalance = (balance: import('../types').CashScrollOpeningBalance, accountId?: number): Promise<import('../types').CashScrollOpeningBalance> =>
  api.put('/cashier/cash-scroll-opening-balance', balance, { params: { account_id: accountId } }).then(r => r.data);

export const createCashScrollEntry = (payload: import('../types').CashScrollBookCreate): Promise<import('../types').CashScrollBookEntry> =>
  api.post('/cashier/cash-scroll-entries', payload).then(r => r.data);

export const deleteCashScrollEntry = (id: number): Promise<void> =>
  api.delete(`/cashier/cash-scroll-entries/${id}`).then(r => r.data);

// Cheque Issue Book
export const fetchChequeIssueEntries = (startDate?: string, endDate?: string): Promise<import('../types').ChequeIssueBookEntry[]> =>
  api.get('/cashier/cheque-issue-entries', { params: { start_date: startDate, end_date: endDate } }).then(r => r.data);

export const createChequeIssueEntry = (payload: import('../types').ChequeIssueBookCreate): Promise<import('../types').ChequeIssueBookEntry> =>
  api.post('/cashier/cheque-issue-entries', payload).then(r => r.data);

export const deleteChequeIssueEntry = (id: number): Promise<void> =>
  api.delete(`/cashier/cheque-issue-entries/${id}`).then(r => r.data);

// Cashier Audit Summary
export const fetchCashierAuditSummary = (startDate: string, endDate: string): Promise<import('../types').CashierAuditSummary> =>
  api.get('/cashier/audit-summary', { params: { start_date: startDate, end_date: endDate } }).then(r => r.data);

export const generate30DaysCashierTestData = (): Promise<{ message: string; payment_vouchers: number; receipt_vouchers: number; rent_bills: number }> =>
  api.post('/cashier/generate-30-days-test-data').then(r => r.data);

export const delete30DaysCashierTestData = (): Promise<{ message: string; payment_vouchers_deleted: number; receipt_vouchers_deleted: number; rent_bills_deleted: number; cash_scroll_entries_deleted: number; cheque_issues_deleted: number }> =>
  api.delete('/cashier/delete-test-data').then(r => r.data);

// Upload Payment Receipt Document
export const uploadCashierReceipt = (file: File): Promise<{ filename: string; filepath: string }> => {
  const formData = new FormData();
  formData.append('file', file);
  return api.post('/cashier/upload', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  }).then(r => r.data);
};


// ─── Shopkeeper API ──────────────────────────────────────────────────────────

// Auto-number generators
export const fetchNextShopTaxInvoiceNo = (date?: string): Promise<{ invoice_no: string }> =>
  api.get('/shopkeeper/next-tax-invoice-no', { params: { v_date: date } }).then(r => r.data);

export const reserveShopTaxInvoiceNo = (date: string): Promise<{ invoice_no: string }> =>
  api.post('/shopkeeper/tax-invoices/reserve', null, { params: { v_date: date } }).then(r => r.data);

export const fetchNextShopRetailBillNo = (date?: string): Promise<{ bill_no: string }> =>
  api.get('/shopkeeper/next-retail-bill-no', { params: { v_date: date } }).then(r => r.data);

export const reserveShopRetailBillNo = (date: string): Promise<{ bill_no: string }> =>
  api.post('/shopkeeper/retail-bills/reserve', null, { params: { v_date: date } }).then(r => r.data);

// 1. Selling Rate Book
export const fetchSellingRateEntries = (startDate?: string, endDate?: string): Promise<import('../types').ShopSellingRateEntry[]> =>
  api.get('/shopkeeper/selling-rate-entries', { params: { start_date: startDate, end_date: endDate } }).then(r => r.data);

export const createSellingRateEntry = (payload: import('../types').ShopSellingRateCreate): Promise<import('../types').ShopSellingRateEntry> =>
  api.post('/shopkeeper/selling-rate-entries', payload).then(r => r.data);

export const updateSellingRateEntry = (id: number, payload: import('../types').ShopSellingRateCreate): Promise<import('../types').ShopSellingRateEntry> =>
  api.put(`/shopkeeper/selling-rate-entries/${id}`, payload).then(r => r.data);

export const deleteSellingRateEntry = (id: number): Promise<void> =>
  api.delete(`/shopkeeper/selling-rate-entries/${id}`).then(r => r.data);

// 2. Shop Tax Invoices
export const fetchShopTaxInvoices = (startDate?: string, endDate?: string): Promise<import('../types').ShopTaxInvoice[]> =>
  api.get('/shopkeeper/tax-invoices', { params: { start_date: startDate, end_date: endDate } }).then(r => r.data);

export const createShopTaxInvoice = (payload: import('../types').ShopTaxInvoiceCreate): Promise<import('../types').ShopTaxInvoice> =>
  api.post('/shopkeeper/tax-invoices', payload).then(r => r.data);

export const updateShopTaxInvoice = (id: number, payload: import('../types').ShopTaxInvoiceCreate): Promise<import('../types').ShopTaxInvoice> =>
  api.put(`/shopkeeper/tax-invoices/${id}`, payload).then(r => r.data);

export const deleteShopTaxInvoice = (id: number): Promise<void> =>
  api.delete(`/shopkeeper/tax-invoices/${id}`).then(r => r.data);

// 3. Shop Retail Bills
export const fetchShopRetailBills = (startDate?: string, endDate?: string): Promise<import('../types').ShopRetailBill[]> =>
  api.get('/shopkeeper/retail-bills', { params: { start_date: startDate, end_date: endDate } }).then(r => r.data);

export const createShopRetailBill = (payload: import('../types').ShopRetailBillCreate): Promise<import('../types').ShopRetailBill> =>
  api.post('/shopkeeper/retail-bills', payload).then(r => r.data);

export const updateShopRetailBill = (id: number, payload: import('../types').ShopRetailBillCreate): Promise<import('../types').ShopRetailBill> =>
  api.put(`/shopkeeper/retail-bills/${id}`, payload).then(r => r.data);

export const deleteShopRetailBill = (id: number): Promise<void> =>
  api.delete(`/shopkeeper/retail-bills/${id}`).then(r => r.data);


// 4. Pesticide Sale Register
export const fetchPesticideSales = (startDate?: string, endDate?: string): Promise<import('../types').PesticideSaleEntry[]> =>
  api.get('/shopkeeper/pesticide-sales', { params: { start_date: startDate, end_date: endDate } }).then(r => r.data);

export const createPesticideSale = (payload: import('../types').PesticideSaleEntryCreate): Promise<import('../types').PesticideSaleEntry> =>
  api.post('/shopkeeper/pesticide-sales', payload).then(r => r.data);

export const updatePesticideSale = (id: number, payload: import('../types').PesticideSaleEntryCreate): Promise<import('../types').PesticideSaleEntry> =>
  api.put(`/shopkeeper/pesticide-sales/${id}`, payload).then(r => r.data);

export const deletePesticideSale = (id: number): Promise<void> =>
  api.delete(`/shopkeeper/pesticide-sales/${id}`).then(r => r.data);

export const syncInventoryPurchase = (payload: {
  memo_no?: string;
  date?: string;
  supplier_name?: string;
  product_name: string;
  qty: number;
  total_amount: number;
  remarks?: string;
  created_by?: string;
}): Promise<any> => api.post('/shopkeeper/inventory-purchase-sync', payload).then(r => r.data);

// 5. Shopkeeper Audit Summary
export const fetchShopkeeperAuditSummary = (startDate: string, endDate: string): Promise<import('../types').ShopkeeperAuditSummary> =>
  api.get('/shopkeeper/audit-summary', { params: { start_date: startDate, end_date: endDate } }).then(r => r.data);

// 6. Product Master DB APIs
export interface DBProductItem {
  id: number;
  category: string;
  name_en: string;
  name_mr: string;
}

export const fetchPesticideProducts = (): Promise<DBProductItem[]> =>
  api.get('/shopkeeper/products').then(r => r.data);

export const createPesticideProduct = (name_en: string, name_mr?: string, category?: string): Promise<DBProductItem> =>
  api.post('/shopkeeper/products', { name_en, name_mr, category }).then(r => r.data);

// Generic persisted dropdown options (rent categories, voucher particulars, ...)
export const fetchListOptions = (category: string): Promise<string[]> =>
  api.get('/masters/options', { params: { category } }).then(r => r.data);

export const createListOption = (category: string, name: string): Promise<string[]> =>
  api.post('/masters/options', { category, name }).then(r => r.data);

// Rent bill B.No./V.No.: reserve on Generate (placeholder row persisted), release on Reset
export const reserveRentReference = (date: string): Promise<{ reference_no: string; invoice_no: string }> =>
  api.post('/cashier/rent-reference/reserve', { v_date: date }).then(r => r.data);

export const releaseRentReference = (billNo: string): Promise<{ released: boolean }> =>
  api.post('/cashier/rent-reference/release', { bill_no: billNo }).then(r => r.data);

// Per-account ledger entries for the drill-down (with bill/voucher numbers)
export const fetchLedgerEntries = (account: string, year?: number, fromDate?: string, toDate?: string): Promise<LedgerEntry[]> =>
  api.get('/ledger/entries', { params: { account, year, from_date: fromDate, to_date: toDate } }).then(r => r.data);


// 7. Test Data Generator API
export const generate30DaysTestData = (): Promise<{ message: string; selling_rate_entries: number; tax_invoices: number; retail_bills: number; pesticide_sales: number }> =>
  api.post('/shopkeeper/generate-30-days-test-data').then(r => r.data);

export const delete30DaysTestData = (): Promise<{ message: string; selling_rate_deleted: number; tax_invoices_deleted: number; retail_bills_deleted: number; pesticide_sales_deleted: number }> =>
  api.delete('/shopkeeper/delete-test-data').then(r => r.data);

// ─── Meeting Notice (Accountant) API ───────────────────────────────────────
export const fetchNextMeetingNoticeNo = (): Promise<{ notice_no: string }> =>
  api.get('/accountant/meeting-notices/next-notice-no').then(r => r.data);

export const fetchMeetingNotices = (startDate?: string, endDate?: string, search?: string): Promise<import('../types').MeetingNotice[]> =>
  api.get('/accountant/meeting-notices', { params: { start_date: startDate, end_date: endDate, search } }).then(r => r.data);

export const createMeetingNotice = (payload: import('../types').MeetingNoticeCreate): Promise<import('../types').MeetingNotice> =>
  api.post('/accountant/meeting-notices', payload).then(r => r.data);

export const updateMeetingNotice = (id: number, payload: import('../types').MeetingNoticeCreate): Promise<import('../types').MeetingNotice> =>
  api.put(`/accountant/meeting-notices/${id}`, payload).then(r => r.data);

export const deleteMeetingNotice = (id: number): Promise<void> =>
  api.delete(`/accountant/meeting-notices/${id}`).then(r => r.data);

export const generate30DaysMeetingNoticesTestData = (): Promise<{ message: string; count: number }> =>
  api.post('/accountant/meeting-notices/generate-30-days-test-data').then(r => r.data);

export const delete30DaysMeetingNoticesTestData = (): Promise<{ message: string; deleted_count: number }> =>
  api.delete('/accountant/meeting-notices/delete-test-data').then(r => r.data);

// ─── Daily Balance & One-Time Initial Opening Balance API ────────────────────
export const fetchDailyBalance = (date?: string): Promise<import('../types').DailyBalanceSummary> =>
  api.get('/cashier/daily-balance', { params: { v_date: date } }).then(r => r.data);

export const setInitialOpeningBalance = (payload: import('../types').SystemBalanceSettingCreate): Promise<import('../types').DailyBalanceSummary> =>
  api.post('/cashier/set-initial-opening-balance', payload).then(r => r.data);

// ─── Yearly Audit Reports API ────────────────────────────────────────────────
export interface SavedAuditReport {
  id: number;
  report_type: string; // "RECEIPT_PAYMENT", "TRADING", "PROFIT_LOSS", "BALANCE_SHEET"
  financial_year: string;
  from_date: string;
  to_date: string;
  header_title_en?: string;
  header_title_mr?: string;
  header_period_text?: string;
  data_json: string;
  created_by?: string;
  created_at?: string;
  updated_at?: string;
}

export const saveAuditReport = (payload: {
  report_type: string;
  financial_year: string;
  from_date: string;
  to_date: string;
  header_title_en?: string;
  header_title_mr?: string;
  header_period_text?: string;
  data_json: string;
  created_by?: string;
}): Promise<SavedAuditReport> => api.post('/audit-reports/save', payload).then(r => r.data);

export const listAuditReports = (reportType?: string): Promise<SavedAuditReport[]> =>
  api.get('/audit-reports/list', { params: { report_type: reportType } }).then(r => r.data);

export const getAuditReport = (reportType: string, financialYear: string): Promise<SavedAuditReport> =>
  api.get('/audit-reports/get', { params: { report_type: reportType, financial_year: financialYear } }).then(r => r.data);








