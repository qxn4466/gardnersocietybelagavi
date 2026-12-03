import React, { useState, useEffect } from 'react';
import { Printer, Trash2, CheckCircle2, AlertCircle, Zap, Calendar, Search, BookOpen, Loader2, Info } from 'lucide-react';
import { fetchAccounts, fetchCashScrollRegister, saveCashScrollOpeningBalance, fetchOffice, generate30DaysCashierTestData, delete30DaysCashierTestData } from '../../api/client';
import type { AccountMaster, CashScrollDay, CashScrollRegister, CashScrollRegisterEntry, User, OfficeMaster } from '../../types';
import { useTranslation } from '../../hooks/useTranslation';

interface CashScrollBookFormProps {
  user?: User | null;
}

const societyDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
});

const formatAmount = (amount: number | string) =>
  Number(amount).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const CashScrollBookForm: React.FC<CashScrollBookFormProps> = () => {
  const { lang } = useTranslation();
  const [today, setToday] = useState(() => societyDate.format(new Date()));
  const [startDateFilter, setStartDateFilter] = useState(() => societyDate.format(Date.now() - 30 * 86_400_000));
  const [endDateFilter, setEndDateFilter] = useState(today);
  const [searchTerm, setSearchTerm] = useState('');
  const [accounts, setAccounts] = useState<AccountMaster[]>([]);
  const [accountId, setAccountId] = useState<number>();
  const [editingOpening, setEditingOpening] = useState(false);
  const [openingDate, setOpeningDate] = useState('');
  const [openingAmount, setOpeningAmount] = useState('');
  const [savingOpening, setSavingOpening] = useState(false);
  const [historyVersion, setHistoryVersion] = useState(0);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState(false);

  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);

  const [register, setRegister] = useState<CashScrollRegister | null>(null);
  const [office, setOffice] = useState<OfficeMaster | null>(null);
  const [showPrintModal, setShowPrintModal] = useState(false);

  useEffect(() => {
    const checkDate = () => {
      const date = societyDate.format(new Date());
      if (date === today) return;
      setToday(date);
      setStartDateFilter(start => start === today ? date : start);
      setEndDateFilter(end => end === today ? date : end);
    };
    const timer = window.setInterval(checkDate, 1000);
    window.addEventListener('focus', checkDate);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', checkDate);
    };
  }, [today]);

  useEffect(() => {
    fetchOffice().then(setOffice).catch(() => {});
    fetchAccounts().then(setAccounts).catch(() => {
      setMsg({ type: 'error', text: lang === 'mr' ? 'खाती लोड होऊ शकली नाहीत.' : 'Could not load accounts.' });
    });
  }, [lang]);

  useEffect(() => {
    let ignore = false;
    setRegister(null);
    if (!startDateFilter || !endDateFilter || startDateFilter > endDateFilter) {
      setHistoryLoading(false);
      setHistoryError(true);
      return;
    }
    setHistoryLoading(true);
    setHistoryError(false);
    fetchCashScrollRegister(startDateFilter, endDateFilter, accountId)
      .then(data => { if (!ignore) setRegister(data); })
      .catch(() => { if (!ignore) setHistoryError(true); })
      .finally(() => { if (!ignore) setHistoryLoading(false); });
    return () => { ignore = true; };
  }, [startDateFilter, endDateFilter, accountId, historyVersion]);

  const reloadHistory = () => setHistoryVersion(version => version + 1);

  const saveOpening = async (event: React.FormEvent) => {
    event.preventDefault();
    setSavingOpening(true);
    setMsg(null);
    try {
      await saveCashScrollOpeningBalance({ balance_date: openingDate, amount: openingAmount }, accountId);
      setEditingOpening(false);
      reloadHistory();
    } catch {
      setMsg({ type: 'error', text: lang === 'mr' ? 'सुरुवातीची शिल्लक जतन झाली नाही.' : 'Could not save the starting balance.' });
    } finally {
      setSavingOpening(false);
    }
  };

  const showToday = () => {
    const date = societyDate.format(new Date());
    setToday(date);
    setStartDateFilter(date);
    setEndDateFilter(date);
    setSearchTerm('');
    reloadHistory();
  };

  const days = register?.days ?? [];
  let currentDay = days.find(day => day.date === today);
  if (!currentDay && startDateFilter < today && today < endDateFilter) {
    const previousDay = [...days].reverse().find(day => day.date < today);
    if (previousDay) {
      currentDay = { date: today, opening: previousDay.closing, closing: previousDay.closing, received: '0', paid: '0', entries: [] };
    }
  }
  const displayDays = currentDay ? [currentDay, ...days.filter(day => day.date !== today)] : days;
  const search = searchTerm.toLowerCase();
  const matchingDays = displayDays.map(day => ({
    ...day,
    entries: day.entries.filter(row =>
      [row.item_details, row.from_received_paid, row.reference_no].some(value => value?.toLowerCase().includes(search))
    ),
  }));
  const accountName = accounts.find(account => account.id === accountId)?.account_name
    ?? (lang === 'mr' ? 'एकत्रित रोख नोंदवही' : 'Combined Cash Register');

  const totalsFooter = (entries: CashScrollRegisterEntry[]) => {
    let receivedPaise = 0;
    let paidPaise = 0;
    for (const entry of entries) {
      receivedPaise += Math.round(Number(entry.received_amount || 0) * 100);
      paidPaise += Math.round(Number(entry.paid_amount || 0) * 100);
    }
    const todaySummary = currentDay ? [
      {
        label: lang === 'mr' ? 'आजची अंतिम शिल्लक' : "Today's Closing Balance",
        amount: currentDay.closing,
        color: '#166534',
      },
      {
        label: lang === 'mr' ? 'आजची निव्वळ व्यवहार रक्कम' : "Today's Net Transaction Amount",
        amount: (Math.round(Number(currentDay.received) * 100) - Math.round(Number(currentDay.paid) * 100)) / 100,
      },
    ] : [];
    return (
      <tfoot>
        <tr style={{ background: '#eff6ff', fontWeight: 700, borderTop: '1px solid var(--border-subtle)' }}>
          <th scope="row" colSpan={4} style={{ padding: 6, textAlign: 'left' }}>
            {lang === 'mr' ? 'एकूण जमा आणि नावे' : 'Total Received and Total Paid'}
          </th>
          <td style={{ padding: 6, textAlign: 'right' }}>₹{formatAmount(receivedPaise / 100)}</td>
          <td style={{ padding: 6, textAlign: 'right' }}>₹{formatAmount(paidPaise / 100)}</td>
        </tr>
        {todaySummary.map(({ label, amount, color }) => (
          <tr key={label} style={{ background: '#eff6ff' }}>
            <th scope="row" colSpan={4} style={{ padding: 6, textAlign: 'left', color, fontWeight: 700 }}>{label}</th>
            <td style={{ padding: 6, textAlign: 'right', color, fontWeight: 700 }}>₹{formatAmount(amount)}</td>
            <td />
          </tr>
        ))}
      </tfoot>
    );
  };

  const balanceRow = (day: CashScrollDay) => {
    const opening = day.date === today;
    const fontWeight = opening ? 800 : 700;
    const label = opening
      ? (lang === 'mr' ? 'सुरुवातीची शिल्लक' : 'Opening Balance')
      : (lang === 'mr' ? 'अंतिम शिल्लक' : 'Closing Balance');
    return (
      <tr style={{ background: '#eff6ff', fontWeight: 700 }}>
        <td colSpan={3} style={{ padding: 6 }}>{day.date}</td>
        <th scope="row" style={{ padding: 6, textAlign: 'left', color: '#166534', fontWeight }}>{label}</th>
        <td style={{ padding: 6, textAlign: 'right', color: '#166534', fontWeight }}>₹{formatAmount(opening ? day.opening : day.closing)}</td>
        <td />
      </tr>
    );
  };

  return (
    <div>
      {msg && (
        <div className={`alert ${msg.type === 'info' ? 'alert-info' : msg.type === 'success' ? 'alert-success' : 'alert-error'}`} style={{ marginBottom: 16 }}>
          {msg.type === 'info' ? <Loader2 size={16} className="spinner" /> : msg.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
          {msg.text}
        </div>
      )}

      {/* General Ledger Card Table */}
      <div className="card" style={{ borderTop: '4px solid #4f46e5', boxShadow: '0 4px 24px rgba(79, 70, 229, 0.1)', overflow: 'hidden' }}>
        <div style={{ padding: '14px 18px', background: '#fff', borderBottom: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ background: '#dbeafe', padding: 8, borderRadius: 8, color: '#1e40af', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <BookOpen size={20} />
            </div>
            <div>
              <h4 style={{ fontSize: 15, fontWeight: 700, margin: 0, color: 'var(--text-primary)' }}>
                {lang === 'mr' ? 'रोख स्क्रोल पुस्तक नोंदवही' : 'Cash Scroll Book Register'}
              </h4>
              <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                {lang === 'mr' ? 'फक्त रोख व्यवहार — स्वयंचलित नोंदी' : 'Cash transactions only — auto-filled entries'}
              </span>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              style={{ background: '#fef3c7', color: '#92400e', borderColor: '#fde68a', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}
              onClick={async () => {
                if (!window.confirm(lang === 'mr' ? 'मागील ३० दिवसांचा कॅशियर चाचणी डेटा तयार करायचा आहे का?' : 'Generate 30 days cashier test data?')) return;
                setLoading(true);
                try {
                  const res = await generate30DaysCashierTestData();
                  setMsg({
                    type: 'success',
                    text: (lang === 'mr' ? '३० दिवसांचा कॅशियर डेटा यशस्वीरित्या जोडला गेला! ' : 'Successfully generated 30 days cashier test data! ') + res.message
                  });
                  reloadHistory();
                } catch {
                  setMsg({ type: 'error', text: lang === 'mr' ? 'चाचणी डेटा तयार करताना त्रुटी आली.' : 'Error generating test data.' });
                } finally {
                  setLoading(false);
                }
              }}
            >
              <Zap size={14} color="#d97706" />
              {lang === 'mr' ? '⚡ ३० दिवसांचा चाचणी डेटा' : '⚡ Generate 30 Days Data'}
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              style={{ background: '#fee2e2', color: '#991b1b', borderColor: '#fca5a5', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}
              onClick={async () => {
                if (!window.confirm(lang === 'mr' ? 'सर्व कॅशियर चाचणी डेटा हटवायचा आहे का?' : 'Delete generated cashier test data?')) return;
                setLoading(true);
                try {
                  const res = await delete30DaysCashierTestData();
                  setMsg({
                    type: 'success',
                    text: (lang === 'mr' ? 'सर्व चाचणी डेटा हटवला गेला! ' : 'Successfully deleted test data! ') + res.message
                  });
                  reloadHistory();
                } catch {
                  setMsg({ type: 'error', text: lang === 'mr' ? 'चाचणी डेटा हटवताना त्रुटी आली.' : 'Error deleting test data.' });
                } finally {
                  setLoading(false);
                }
              }}
            >
              <Trash2 size={14} /> {lang === 'mr' ? 'चाचणी डेटा हटवा' : 'Delete Test Data'}
            </button>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowPrintModal(true)} disabled={historyLoading || historyError}>
              <Printer size={14} /> {lang === 'mr' ? 'स्क्रोल प्रिंट' : 'Print Scroll'}
            </button>
          </div>
        </div>

        <div className="no-print" style={{
          padding: '12px 18px',
          background: '#eff6ff',
          borderBottom: '1px solid var(--border-subtle)',
          display: 'flex',
          gap: 10,
          alignItems: 'flex-start'
        }}>
          <Info size={16} color="#1d4ed8" style={{ flexShrink: 0, marginTop: 2 }} />
          <span style={{ fontSize: 12.5, color: '#1e40af', fontWeight: 600, lineHeight: 1.5 }}>
            {lang === 'mr'
              ? 'हे नोंदवही फक्त रोख (Cash) व्यवहारांसाठी आहे. येथे फील्ड मॅन्युअली भरली जात नाहीत — नोंदी स्वयंचलितपणे खालील फॉर्ममधून येतात: १) जमा-नावे खाते फॉर्म (Credit-Debit Account Form) २) भाडे बिल फॉर्म (Rent Bill). रोख जमा "जमा" रकान्यात, रोख नावे "नावे" रकान्यात दिसतात.'
              : 'This register is for CASH transactions only — fields are not typed in manually. Entries are auto-filled from: 1) the Credit-Debit Account Form and 2) the Rent Bill Form. Cash receipts appear under Received, cash payments under Paid.'}
          </span>
        </div>

        <div className="no-print" style={{
          padding: '12px 18px',
          background: '#f8fafc',
          borderBottom: '1px solid var(--border-subtle)',
          display: 'flex',
          gap: 16,
          alignItems: 'center',
          flexWrap: 'wrap'
        }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {lang === 'mr' ? 'खाते' : 'Account'}
            <select className="form-input" value={accountId ?? ''} disabled={savingOpening}
              onChange={event => {
                setAccountId(event.target.value ? Number(event.target.value) : undefined);
                setEditingOpening(false);
                setSearchTerm('');
              }}>
              <option value="">{lang === 'mr' ? 'एकत्रित रोख नोंदवही' : 'Combined Cash Register'}</option>
              {accounts.map(account => <option key={account.id} value={account.id}>{account.account_name}</option>)}
            </select>
          </label>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Calendar size={15} color="var(--blue-600)" />
            <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-secondary)' }}>{lang === 'mr' ? 'कालावधी:' : 'Period:'}</span>
            <input type="date" className="form-input" style={{ width: 140, padding: '4px 8px', fontSize: 13 }} value={startDateFilter} onChange={e => setStartDateFilter(e.target.value)} />
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>to</span>
            <input type="date" className="form-input" style={{ width: 140, padding: '4px 8px', fontSize: 13 }} value={endDateFilter} onChange={e => setEndDateFilter(e.target.value)} />
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={showToday}>
            {lang === 'mr' ? 'आज' : 'Today'}
          </button>
          <button type="button" className="btn btn-secondary btn-sm" disabled={!register || savingOpening} onClick={() => {
            setOpeningDate(register?.starting_balance?.balance_date ?? startDateFilter);
            setOpeningAmount(register?.starting_balance?.amount ?? '');
            setEditingOpening(true);
          }}>
            {lang === 'mr' ? 'सुरुवातीची शिल्लक संपादित करा' : 'Edit Starting Balance'}
          </button>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Search size={14} color="var(--text-secondary)" />
            <input type="text" className="form-input" style={{ width: 220, padding: '4px 8px', fontSize: 13 }} placeholder={lang === 'mr' ? 'शोधा (तपशील)...' : 'Search particulars...'} value={searchTerm} onChange={e => setSearchTerm(e.target.value)} />
          </div>
        </div>

        {editingOpening && (
          <form className="no-print" onSubmit={saveOpening} style={{ padding: '12px 18px', display: 'flex', alignItems: 'end', flexWrap: 'wrap', gap: 12 }}>
            <label>{lang === 'mr' ? 'लागू दिनांक' : 'Effective Date'}
              <input type="date" className="form-input" value={openingDate} onChange={event => setOpeningDate(event.target.value)} required />
            </label>
            <label>{lang === 'mr' ? 'सुरुवातीची शिल्लक (₹)' : 'Starting Balance (₹)'}
              <input type="number" step="0.01" className="form-input" value={openingAmount}
                onChange={event => setOpeningAmount(event.target.value)} required />
            </label>
            <button className="btn btn-primary btn-sm" type="submit" disabled={savingOpening}>{lang === 'mr' ? 'जतन करा' : 'Save Balance'}</button>
            <button className="btn btn-secondary btn-sm" type="button" disabled={savingOpening}
              onClick={() => setEditingOpening(false)}>{lang === 'mr' ? 'रद्द करा' : 'Cancel'}</button>
          </form>
        )}

        <div className="table-wrapper">
          {historyLoading ? (
            <div className="loading-overlay" role="status">
              <span className="spinner" /> {lang === 'mr' ? 'स्क्रोल नोंदी लोड होत आहेत…' : 'Loading cash scroll entries…'}
            </div>
          ) : historyError ? (
            <div className="alert alert-error" role="alert">
              {lang === 'mr' ? 'स्क्रोल नोंदी लोड होऊ शकल्या नाहीत.' : 'Could not load cash scroll entries.'}
            </div>
          ) : (
            <table className="data-table" style={{ width: '100%' }}>
              <thead>
                <tr>
                  <th style={{ width: 100 }}>{lang === 'mr' ? 'दिनांक' : 'Date'}</th>
                  <th style={{ width: 80 }}>{lang === 'mr' ? 'पान क्र.' : 'Page No.'}</th>
                  <th style={{ width: 130 }}>{lang === 'mr' ? 'बिल / व्हाऊचर क्र.' : 'Bill / Voucher No.'}</th>
                  <th>{lang === 'mr' ? 'कोणाकडून आले व दिले (Particulars)' : 'From Received and Paid'}</th>
                  <th style={{ textAlign: 'right', color: '#16a34a', width: 130 }}>{lang === 'mr' ? 'जमा (Received ₹)' : 'Received (₹)'}</th>
                  <th style={{ textAlign: 'right', color: '#dc2626', width: 130 }}>{lang === 'mr' ? 'नावे (Paid ₹)' : 'Paid (₹)'}</th>
                </tr>
              </thead>
              <tbody>
                {matchingDays.map(day => (
                  <React.Fragment key={day.date}>
                    {day.date === today && balanceRow(day)}
                    {day.date === today && day.entries.length === 0 && (
                      <tr><td colSpan={6}>{lang === 'mr' ? 'जुळणाऱ्या नोंदी नाहीत' : 'No matching entries'}</td></tr>
                    )}
                    {day.entries.map((row, idx) => (
                  <tr
                    key={row.id}
                    style={{
                      background: idx % 2 === 0 ? '#ffffff' : '#f8fafc',
                      borderLeft: '3px solid #4f46e5',
                    }}
                  >
                    <td style={{ color: 'var(--text-muted)', fontSize: 12 }}>{row.date}</td>
                    <td style={{ fontFamily: 'monospace' }}>{row.page_no || '—'}</td>
                    <td style={{ fontWeight: 700, color: 'var(--text-brand)', fontFamily: 'monospace' }}>{row.reference_no || '—'}</td>
                    <td style={{ fontWeight: 600, whiteSpace: 'pre-line' }}>{row.item_details || row.from_received_paid}</td>
                    <td style={{ textAlign: 'right', fontFamily: 'monospace', fontWeight: 700, color: '#16a34a' }}>₹{Number(row.received_amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                    <td style={{ textAlign: 'right', fontFamily: 'monospace', fontWeight: 700, color: '#dc2626' }}>₹{Number(row.paid_amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                  </tr>
                    ))}
                    {day.date < today && balanceRow(day)}
                  </React.Fragment>
                ))}
              </tbody>
              {totalsFooter(matchingDays.flatMap(day => day.entries))}
            </table>
          )}
        </div>
      </div>

      {/* Printable Cash Scroll Book Modal matching Document #662 */}
      {showPrintModal && (
        <div className="modal-backdrop" style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 99999
        }}>
          <div className="modal-content" style={{ background: '#fff', width: '95%', maxWidth: 850, padding: 30, borderRadius: 8, boxShadow: '0 20px 40px rgba(0,0,0,0.3)', maxHeight: '90vh', overflowY: 'auto' }}>
            <div className="no-print" style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 20 }}>
              <h4 style={{ fontWeight: 700 }}>{lang === 'mr' ? 'रोख स्क्रोल पुस्तक मुद्रण' : 'Cash Scroll Book Print'}</h4>
              <div>
                <button className="btn btn-primary btn-sm" onClick={() => window.print()} style={{ marginRight: 8 }}>
                  <Printer size={14} /> {lang === 'mr' ? 'प्रिंट' : 'Print'}
                </button>
                <button className="btn btn-secondary btn-sm" onClick={() => setShowPrintModal(false)}>
                  {lang === 'mr' ? 'बंद करा' : 'Close'}
                </button>
              </div>
            </div>

            {/* Print Container matching Document #662 layout */}
            <div className="printable-scroll-book" style={{ border: '2px solid #000', padding: 24, fontFamily: 'serif', background: '#fff', color: '#000' }}>
              <div style={{ textAlign: 'center', borderBottom: '2px solid #000', paddingBottom: 10, marginBottom: 14 }}>
                <h3 style={{ fontSize: 16, fontWeight: 'bold', margin: 0 }}>
                  {office?.office_name || 'BELGAUM GARDENERS CO-OPERATIVE PRODUCTION SUPPLY AND SALE SOCIETY LTD., BELGAUM'}
                </h3>
                <div style={{ fontSize: 15, fontWeight: 'bold', marginTop: 6, textDecoration: 'underline' }}>
                  CASH SCROLL BOOK REGISTER
                </div>
                <div style={{ fontSize: 13, fontStyle: 'italic', marginTop: 4 }}>
                  {accountName} · {startDateFilter} to {endDateFilter}
                </div>
              </div>

              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12, marginBottom: 20 }}>
                <thead>
                  <tr style={{ background: '#f1f5f9', borderTop: '1px solid #000', borderBottom: '1px solid #000' }}>
                    <th style={{ border: '1px solid #000', padding: 6 }}>Date</th>
                    <th style={{ border: '1px solid #000', padding: 6 }}>Page No.</th>
                    <th style={{ border: '1px solid #000', padding: 6 }}>Bill / Voucher No.</th>
                    <th style={{ border: '1px solid #000', padding: 6 }}>From Received and Paid (Particulars)</th>
                    <th style={{ border: '1px solid #000', padding: 6, textAlign: 'right' }}>Received (₹)</th>
                    <th style={{ border: '1px solid #000', padding: 6, textAlign: 'right' }}>Paid (₹)</th>
                  </tr>
                </thead>
                <tbody>
                  {displayDays.map(day => (
                    <React.Fragment key={day.date}>
                      {day.date === today && balanceRow(day)}
                      {day.entries.map(row => (
                      <tr key={row.id}>
                        <td style={{ border: '1px solid #000', padding: 6 }}>{row.date}</td>
                        <td style={{ border: '1px solid #000', padding: 6 }}>{row.page_no || '-'}</td>
                        <td style={{ border: '1px solid #000', padding: 6 }}>{row.reference_no || '—'}</td>
                        <td style={{ border: '1px solid #000', padding: 6, whiteSpace: 'pre-line' }}>{row.item_details || row.from_received_paid}</td>
                        <td style={{ border: '1px solid #000', padding: 6, textAlign: 'right' }}>₹{Number(row.received_amount || 0).toFixed(2)}</td>
                        <td style={{ border: '1px solid #000', padding: 6, textAlign: 'right' }}>₹{Number(row.paid_amount || 0).toFixed(2)}</td>
                      </tr>
                      ))}
                      {day.date < today && balanceRow(day)}
                    </React.Fragment>
                  ))}
                </tbody>
                {totalsFooter(displayDays.flatMap(day => day.entries))}
              </table>

              <div style={{ display: 'flex', justifyContent: 'space-between', textAlign: 'center', fontSize: 12, fontWeight: 'bold', marginTop: 40 }}>
                <div>Clerk's Signature<br /><br />_______________</div>
                <div>Accountant's Signature<br /><br />_______________</div>
                <div>Cashier's Signature<br /><br />_______________</div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CashScrollBookForm;
