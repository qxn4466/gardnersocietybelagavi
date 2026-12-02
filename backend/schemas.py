import json
import re
from datetime import date, datetime
from decimal import Decimal
from typing import Optional, List
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


# ─── Auth / User ──────────────────────────────────────────────────────────────
class LoginRequest(BaseModel):
    username: str
    password: str


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    username: str
    full_name: str
    role: str


class LoginResponse(UserOut):
    access_token: str
    expires_at: datetime


# ─── Office Master ─────────────────────────────────────────────────────────────
class OfficeMasterBase(BaseModel):
    gst_no: str
    phone1: Optional[str] = None
    phone2: Optional[str] = None
    office_name: str
    address: Optional[str] = None


class OfficeMasterOut(OfficeMasterBase):
    model_config = ConfigDict(from_attributes=True)
    id: int


# ─── Transaction Type Master ────────────────────────────────────────────────────
class TransactionTypeBase(BaseModel):
    name: str
    cash_book_column: str
    ledger_account: str
    entry_type: Optional[str] = "CREDIT"
    display_order: int = 0


class TransactionTypeOut(TransactionTypeBase):
    model_config = ConfigDict(from_attributes=True)
    id: int


class TransactionTypeCreate(BaseModel):
    name: str
    entry_type: Optional[str] = "CREDIT"  # "CREDIT", "DEBIT" or "BOTH"


class ListOptionCreate(BaseModel):
    category: str
    name: str




# ─── Account Master ─────────────────────────────────────────────────────────────
class AccountMasterBase(BaseModel):
    account_name: str


class AccountMasterOut(AccountMasterBase):
    model_config = ConfigDict(from_attributes=True)
    id: int


# ─── Transaction ────────────────────────────────────────────────────────────────
class TransactionCreate(BaseModel):
    date: date
    customer_id: Optional[str] = None
    bill_no: Optional[str] = None
    voucher_no: Optional[str] = None
    mobile_no: Optional[str] = None
    customer_name: str
    particulars: Optional[str] = None
    transaction_type_id: Optional[int] = 1
    entry_nature: Optional[str] = "CREDIT"
    payment_mode: Optional[str] = "CASH"
    attachments: Optional[str] = None
    amount_rs: Decimal
    amount_ps: Decimal = Decimal("0.00")
    remarks: Optional[str] = None
    status: Optional[str] = "POSTED"


class TransactionOut(TransactionCreate):
    model_config = ConfigDict(from_attributes=True)
    id: int
    cash_memo_no: str
    status: str = "POSTED"
    created_at: Optional[datetime] = None
    created_by: Optional[str] = None
    created_by_user_id: Optional[int] = None
    transaction_type: Optional[TransactionTypeOut] = None


# ─── Cash Book Row ──────────────────────────────────────────────────────────────
class CashBookRow(BaseModel):
    id: int
    date: date
    customer_id: Optional[str] = ""
    bill_no: Optional[str] = ""
    voucher_no: Optional[str] = ""
    lf_no: str
    name: str
    particulars: Optional[str] = ""
    cash_memo_no: str
    transaction_type: str
    cash_book_column: str
    amount: Decimal
    # All 16 columns — zero if not applicable
    shares: Decimal = Decimal("0")
    purchases: Decimal = Decimal("0")
    commissions: Decimal = Decimal("0")
    loan_ac: Decimal = Decimal("0")
    interest: Decimal = Decimal("0")
    pigmi_comm: Decimal = Decimal("0")
    bank_current: Decimal = Decimal("0")
    advance: Decimal = Decimal("0")
    lakshmi_pigmi_deposit: Decimal = Decimal("0")
    vegetable_comm: Decimal = Decimal("0")
    sundary_ac: Decimal = Decimal("0")
    cash_sales: Decimal = Decimal("0")
    pesticide_sales: Decimal = Decimal("0")
    cold_storage_adv: Decimal = Decimal("0")
    lakshmi_pigmi_deposit_loan: Decimal = Decimal("0")
    lakshmi_pigmi_deposit_interest: Decimal = Decimal("0")
    cgst_9: Decimal = Decimal("0")
    sgst_9: Decimal = Decimal("0")
    cgst_2_5: Decimal = Decimal("0")
    sgst_2_5: Decimal = Decimal("0")
    total: Decimal = Decimal("0")


# ─── Ledger Row ─────────────────────────────────────────────────────────────────
class LedgerRow(BaseModel):
    month: int
    year: int
    month_year_label: str
    account: str
    receipt: Decimal = Decimal("0")
    debit: Decimal = Decimal("0")
    payable: Decimal = Decimal("0")
    receivable: Decimal = Decimal("0")
    remarks: Optional[str] = None


# ─── Next Cash Memo ─────────────────────────────────────────────────────────────
class NextMemoResponse(BaseModel):
    cash_memo_no: str


# ─── Customer / Savings Account ─────────────────────────────────────────────────
class CustomerBase(BaseModel):
    salutation: Optional[str] = "Mr."
    first_name: str
    middle_name: Optional[str] = None
    last_name: str
    mobile_no: Optional[str] = None
    address: Optional[str] = None
    aadhaar_no: Optional[str] = None
    aadhaar_doc_path: Optional[str] = None
    aadhaar_back_doc_path: Optional[str] = None
    pan_no: Optional[str] = None
    pan_doc_path: Optional[str] = None
    opening_balance: Optional[Decimal] = Decimal("0.00")
    status: Optional[str] = "ACTIVE"


class CustomerCreate(CustomerBase):
    customer_id: Optional[str] = None  # If not provided, backend will auto-generate 10-digit ID


class CustomerDocumentUpdate(BaseModel):
    path: Optional[str]


class CustomerOut(CustomerBase):
    model_config = ConfigDict(from_attributes=True)
    id: int
    customer_id: str
    full_name: str
    created_at: Optional[datetime] = None


# ─── Cashier Schemas ─────────────────────────────────────────────────────────

# 1. Payment Voucher
class CashPaymentVoucherCreate(BaseModel):
    date: date
    voucher_no: Optional[str] = None
    paid_to: str
    purpose_remarks: Optional[str] = None
    details_of_expenditure: Optional[str] = None
    amount_rs: Decimal
    amount_words: Optional[str] = None
    receipt_doc_path: Optional[str] = None
    payment_mode: Optional[str] = "CASH"
    cheque_no: Optional[str] = None
    cheque_date: Optional[date] = None
    bank_name: Optional[str] = None
    created_by: Optional[str] = None
    status: Optional[str] = "POSTED"


class CashPaymentVoucherOut(CashPaymentVoucherCreate):
    model_config = ConfigDict(from_attributes=True)
    id: int
    voucher_no: str
    created_at: Optional[datetime] = None


# 2. Receipt Voucher (Cash Memo)
class CashReceiptVoucherCreate(BaseModel):
    date: date
    bill_no: Optional[str] = None
    gst_no: Optional[str] = None
    phone_no: Optional[str] = None
    received_from: str
    particulars: Optional[str] = None
    loan_amount: Decimal = Decimal("0.00")
    interest_amount: Decimal = Decimal("0.00")
    total_amount: Decimal = Decimal("0.00")
    receipt_doc_path: Optional[str] = None
    payment_mode: Optional[str] = "CASH"
    cheque_no: Optional[str] = None
    cheque_date: Optional[date] = None
    bank_name: Optional[str] = None
    created_by: Optional[str] = None
    status: Optional[str] = "POSTED"


class CashReceiptVoucherOut(CashReceiptVoucherCreate):
    model_config = ConfigDict(from_attributes=True)
    id: int
    bill_no: str
    created_at: Optional[datetime] = None


# 3. Rent Bill (Tax Invoice)
class RentBillCreate(BaseModel):
    date: date
    invoice_no: Optional[str] = None
    bill_no: Optional[str] = None
    consignee_name: str
    consignee_address: Optional[str] = None
    particulars: Optional[str] = None
    hsn_sac: Optional[str] = "997212"
    gst_rate: Decimal = Decimal("18.00")
    qty: Decimal = Decimal("1.00")
    rate: Decimal = Decimal("0.00")
    per: Optional[str] = "Month"
    amount: Decimal = Decimal("0.00")
    igst_amount: Decimal = Decimal("0.00")
    sgst_amount: Decimal = Decimal("0.00")
    cgst_amount: Decimal = Decimal("0.00")
    total_amount: Decimal = Decimal("0.00")
    tax_amount_words: Optional[str] = None
    payment_mode: Optional[str] = "CASH"
    cheque_no: Optional[str] = None
    cheque_date: Optional[date] = None
    bank_name: Optional[str] = None
    created_by: Optional[str] = None
    status: Optional[str] = "POSTED"



class RentBillOut(RentBillCreate):
    model_config = ConfigDict(from_attributes=True)
    id: int
    invoice_no: str
    created_at: Optional[datetime] = None


# 4. Cash Scroll Book
class CashScrollBookCreate(BaseModel):
    date: date
    page_no: Optional[str] = None
    voucher_no: Optional[str] = None
    from_received_paid: str
    received_amount: Decimal = Decimal("0.00")
    paid_amount: Decimal = Decimal("0.00")
    cheque_amount: Decimal = Decimal("0.00")
    created_by: Optional[str] = None


class CashScrollBookOut(CashScrollBookCreate):
    model_config = ConfigDict(from_attributes=True)
    id: int
    created_at: Optional[datetime] = None


class CashScrollOpeningBalanceInput(BaseModel):
    balance_date: date
    amount: Decimal = Field(max_digits=12, decimal_places=2)


class CashScrollRegisterEntry(CashScrollBookOut):
    reference_no: Optional[str] = None
    item_details: Optional[str] = None


class CashScrollDay(BaseModel):
    date: date
    opening: Decimal
    received: Decimal
    paid: Decimal
    closing: Decimal
    entries: List[CashScrollRegisterEntry]


class CashScrollRegister(BaseModel):
    starting_balance: Optional[CashScrollOpeningBalanceInput]
    days: List[CashScrollDay]


# 5. Cheque Issue Book
class ChequeIssueBookCreate(BaseModel):
    issue_date: date
    name_to_whom_issued: str
    cheque_no: str
    amount_rs: Decimal
    remarks: Optional[str] = None
    created_by: Optional[str] = None


class ChequeIssueBookOut(ChequeIssueBookCreate):
    model_config = ConfigDict(from_attributes=True)
    id: int
    created_at: Optional[datetime] = None


# 6. Cashier Audit Summary
class CashierAuditSummary(BaseModel):
    start_date: str
    end_date: str
    total_payment_vouchers_count: int
    total_payment_amount: Decimal
    total_receipt_vouchers_count: int
    total_receipt_amount: Decimal
    total_rent_bills_count: int
    total_rent_amount: Decimal
    total_cash_scroll_received: Decimal
    total_cash_scroll_paid: Decimal
    total_cheques_issued_count: int
    total_cheques_amount: Decimal


# ─── SHOP KEEPER SCHEMAS ──────────────────────────────────────────────────────

# 1. Selling Rate Book
class ShopSellingRateCreate(BaseModel):
    date: date
    name: str
    particulars: str
    qty: Decimal = Decimal("1.00")
    unit: Optional[str] = "kg"
    pack_size: Optional[str] = "kg"
    amount: Decimal = Decimal("0.00")
    sgst: Decimal = Decimal("0.00")
    cgst: Decimal = Decimal("0.00")
    hmall: Decimal = Decimal("0.00")
    motor_rent: Decimal = Decimal("0.00")
    total_amount: Decimal = Decimal("0.00")
    net_rate: Decimal = Decimal("0.00")
    selling_rate: Decimal = Decimal("0.00")
    stock_book_no: Optional[str] = None
    sign_status: Optional[str] = "Signed"
    doc_path: Optional[str] = None
    created_by: Optional[str] = None


class ShopSellingRateOut(ShopSellingRateCreate):
    model_config = ConfigDict(from_attributes=True)
    id: int
    created_at: Optional[datetime] = None


# 2. Shop Tax Invoice
class ShopTaxInvoiceLine(BaseModel):
    product_name: str = Field(min_length=1, max_length=250)
    hsn_code: Optional[str] = Field(default="3808", max_length=50)
    qty: Decimal = Field(gt=0, max_digits=10, decimal_places=2)
    rate: Decimal = Field(gt=0, max_digits=12, decimal_places=2)
    sgst_rate: Decimal = Field(default=Decimal("9.00"), ge=0, le=100, decimal_places=2)
    cgst_rate: Decimal = Field(default=Decimal("9.00"), ge=0, le=100, decimal_places=2)
    amount: Optional[Decimal] = None
    sgst_amount: Optional[Decimal] = None
    cgst_amount: Optional[Decimal] = None
    total_amount: Optional[Decimal] = None


class ShopTaxInvoiceCreate(BaseModel):
    date: date
    invoice_no: Optional[str] = None
    customer_name: str = Field(min_length=1, max_length=250)
    customer_phone: Optional[str] = None
    product_name: str
    hsn_code: Optional[str] = "3808"
    qty: Decimal = Decimal("1.00")
    rate: Decimal = Decimal("0.00")
    amount: Decimal = Decimal("0.00")
    sgst_rate: Optional[Decimal] = Decimal("9.00")
    sgst_amount: Optional[Decimal] = Decimal("0.00")
    cgst_rate: Optional[Decimal] = Decimal("9.00")
    cgst_amount: Optional[Decimal] = Decimal("0.00")
    total_amount: Optional[Decimal] = Decimal("0.00")
    doc_path: Optional[str] = None
    created_by: Optional[str] = None
    items: List[ShopTaxInvoiceLine] = Field(default_factory=list, max_length=100)


class ShopTaxInvoiceOut(ShopTaxInvoiceCreate):
    model_config = ConfigDict(from_attributes=True)
    id: int
    invoice_no: str
    created_at: Optional[datetime] = None


# 3. Shop Retail Bill
class ShopRetailBillCreate(BaseModel):
    date: date
    bill_no: Optional[str] = None
    tin_no: Optional[str] = "29540268502"
    customer_name: str = Field(min_length=1, max_length=250)
    particulars: str
    qty: Optional[Decimal] = Decimal("1.00")
    rate: Decimal = Decimal("0.00")
    amount: Decimal = Decimal("0.00")
    sgst_rate: Optional[Decimal] = Decimal("9.00")
    sgst_amount: Optional[Decimal] = Decimal("0.00")
    cgst_rate: Optional[Decimal] = Decimal("9.00")
    cgst_amount: Optional[Decimal] = Decimal("0.00")
    total_amount: Optional[Decimal] = Decimal("0.00")
    seller_signature: Optional[str] = "Seller Signed"
    doc_path: Optional[str] = None
    created_by: Optional[str] = None
    items: List[ShopTaxInvoiceLine] = Field(default_factory=list, max_length=100)


class ShopRetailBillOut(ShopRetailBillCreate):
    model_config = ConfigDict(from_attributes=True)
    id: int
    bill_no: str
    created_at: Optional[datetime] = None


# 4. Pesticide Sale Entry
class PesticideSaleEntryCreate(BaseModel):
    date: date
    customer_name: str
    product_name: str = "Boric Acid"
    qty: Decimal = Decimal("1.00")
    rate: Decimal = Decimal("0.00")
    amount: Decimal = Decimal("0.00")
    batch_no: Optional[str] = None
    remarks: Optional[str] = None
    doc_path: Optional[str] = None
    created_by: Optional[str] = None


class PesticideSaleEntryOut(PesticideSaleEntryCreate):
    model_config = ConfigDict(from_attributes=True)
    id: int
    created_at: Optional[datetime] = None


# 5. Shopkeeper Audit Summary
class ShopkeeperAuditSummary(BaseModel):
    start_date: str
    end_date: str
    total_selling_rate_entries_count: int
    total_selling_rate_amount: Decimal
    total_tax_invoices_count: int
    total_tax_invoice_amount: Decimal
    total_retail_bills_count: int
    total_retail_bill_amount: Decimal
    total_pesticide_sales_count: int
    total_pesticide_sale_amount: Decimal
    grand_shop_sales_total: Decimal

    total_receipt_vouchers_count: int
    total_receipt_amount: Decimal
    total_rent_bills_count: int
    total_rent_bill_amount: Decimal
    total_scroll_received: Decimal
    total_scroll_paid: Decimal
    total_scroll_cheque: Decimal
    total_cheques_issued_count: int
    total_cheques_issued_amount: Decimal


class PesticideProductCreate(BaseModel):
    category: Optional[str] = "General"
    name_en: str
    name_mr: Optional[str] = None


class PesticideProductOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    category: Optional[str] = "General"
    name_en: str
    name_mr: str
    created_at: Optional[datetime] = None


# Meeting Notice (मिटिंग नोटीस)
class MeetingNoticeCreate(BaseModel):
    notice_no: Optional[str] = None
    meeting_date: date
    meeting_time: str = "11:00 AM"
    time_of_day: str = "सकाळी (Morning)"
    recipient_name: str
    meeting_type: str = "Managing Committee Meeting / मॅ. कमिटी मिटिंग"
    agenda_subjects: str
    doc_path: Optional[str] = None
    created_by: Optional[str] = None


class MeetingNoticeOut(MeetingNoticeCreate):
    model_config = ConfigDict(from_attributes=True)
    id: int
    notice_no: str
    created_at: Optional[datetime] = None


# System Opening Balance & Daily Roll-Forward Schemas
class SystemBalanceSettingCreate(BaseModel):
    initial_opening_balance: Decimal = Decimal("0.00")
    balance_date: Optional[date] = Field(default=None, alias="date")


class SystemBalanceSettingOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    initial_opening_balance: Decimal
    initial_balance_date: date
    is_locked: bool


class DailyBalanceSummary(BaseModel):
    selected_date: date
    initial_opening_balance: Decimal
    initial_balance_date: date
    is_locked: bool
    records_empty: bool = False
    opening_balance: Decimal
    today_receipts: Decimal
    today_payments: Decimal
    net_change: Decimal
    closing_balance: Decimal


# Yearly Audit Reports (Receipt & Payment, Trading Account, Profit & Loss, Balance Sheet)
class AuditReportCreate(BaseModel):
    report_type: str  # "RECEIPT_PAYMENT", "TRADING", "PROFIT_LOSS", "BALANCE_SHEET"
    financial_year: str
    from_date: date
    to_date: date
    header_title_en: Optional[str] = None
    header_title_mr: Optional[str] = None
    header_period_text: Optional[str] = None
    data_json: str
    created_by: Optional[str] = "Accountant"

    @field_validator("report_type")
    @classmethod
    def validate_report_type(cls, value: str) -> str:
        allowed = {"RECEIPT_PAYMENT", "TRADING", "PROFIT_LOSS", "BALANCE_SHEET"}
        if value not in allowed:
            raise ValueError("Unsupported audit report type")
        return value

    @field_validator("financial_year")
    @classmethod
    def validate_financial_year(cls, value: str) -> str:
        value = value.strip()
        if not re.fullmatch(r"\d{4}-\d{2}", value):
            raise ValueError("Financial year must use YYYY-YY format, for example 2025-26")
        return value

    @field_validator("data_json")
    @classmethod
    def validate_report_data(cls, value: str) -> str:
        try:
            json.loads(value)
        except (TypeError, json.JSONDecodeError) as exc:
            raise ValueError("Report data must be valid JSON") from exc
        return value

    @model_validator(mode="after")
    def validate_date_range(self):
        if self.from_date > self.to_date:
            raise ValueError("From date must be on or before To date")
        return self


class AuditReportOut(AuditReportCreate):
    model_config = ConfigDict(from_attributes=True)
    id: int
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None
