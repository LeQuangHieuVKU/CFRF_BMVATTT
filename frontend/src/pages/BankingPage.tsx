import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowsClockwise,
  Bank,
  CheckCircle,
  Cookie,
  PaperPlaneTilt,
  ShieldCheck,
  SignIn,
  UserPlus,
} from '@phosphor-icons/react';
import { apiRequest, ApiError } from '../api/client';
import { useAuth } from '../context/useAuth';
import { useI18n } from '../context/useI18n';
import type {
  AccountDto,
  DirectoryEntryDto,
  TransactionDto,
  TransferReceiptDto,
} from '../types/api';
import {
  Badge,
  EmptyState,
  ErrorBanner,
  PageHeader,
  SkeletonCards,
  SkeletonRows,
} from '../components/UiPrimitives';
import { formatCurrency, formatTimestamp } from '../utils/format';

interface DemoAccountPreset {
  username: string;
  password: string;
  role: 'USER' | 'ADMIN';
  noteEn: string;
  noteVi: string;
}

const DEMO_ACCOUNTS: DemoAccountPreset[] = [
  {
    username: 'alice',
    password: 'Password123!',
    role: 'USER',
    noteEn: 'Primary victim ($10,000 + $2,500)',
    noteVi: 'Nạn nhân chính ($10,000 + $2,500)',
  },
  {
    username: 'bob',
    password: 'Password123!',
    role: 'USER',
    noteEn: 'Peer recipient ($5,000)',
    noteVi: 'Người nhận hợp lệ ($5,000)',
  },
  {
    username: 'mallory',
    password: 'Password123!',
    role: 'USER',
    noteEn: 'Attacker account ($1,000)',
    noteVi: 'Tài khoản kẻ tấn công ($1,000)',
  },
  {
    username: 'admin',
    password: 'AdminPass123!',
    role: 'ADMIN',
    noteEn: 'Lab controls & reset ($25,000)',
    noteVi: 'Quản trị cấu hình & reset ($25,000)',
  },
];

export function BankingPage() {
  const { user, cookiePolicy, login, register, refreshCookiePolicy } = useAuth();
  const { t } = useI18n();

  const [authTab, setAuthTab] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState<string>('alice');
  const [password, setPassword] = useState<string>('Password123!');
  const [authSubmitting, setAuthSubmitting] = useState<boolean>(false);
  const [authError, setAuthError] = useState<ApiError | null>(null);
  const [registerNotice, setRegisterNotice] = useState<string | null>(null);

  const [accounts, setAccounts] = useState<AccountDto[]>([]);
  const [directory, setDirectory] = useState<DirectoryEntryDto[]>([]);
  const [transactions, setTransactions] = useState<TransactionDto[]>([]);
  const [loadingBank, setLoadingBank] = useState<boolean>(false);
  const [bankError, setBankError] = useState<ApiError | null>(null);

  const [fromAccount, setFromAccount] = useState<string>('');
  const [toAccount, setToAccount] = useState<string>('');
  const [amount, setAmount] = useState<string>('100.00');
  const [note, setNote] = useState<string>('');
  const [fieldErrors, setFieldErrors] = useState<{ amount?: string; accounts?: string }>({});
  const [transferring, setTransferring] = useState<boolean>(false);
  const [transferError, setTransferError] = useState<ApiError | null>(null);
  const [receipt, setReceipt] = useState<TransferReceiptDto | null>(null);

  const loadBankingData = useCallback(async () => {
    if (!user) return;
    setLoadingBank(true);
    setBankError(null);
    try {
      const [accs, dir, txs] = await Promise.all([
        apiRequest<AccountDto[]>('/api/bank/accounts'),
        apiRequest<DirectoryEntryDto[]>('/api/bank/accounts/directory'),
        apiRequest<TransactionDto[]>('/api/bank/transactions'),
      ]);
      setAccounts(accs);
      setDirectory(dir);
      setTransactions(txs);

      if (accs.length > 0) {
        setFromAccount((prev) =>
          accs.some((a) => a.accountNumber === prev) ? prev : accs[0].accountNumber,
        );
      }
      if (dir.length > 0) {
        setToAccount((prev) => {
          if (prev && dir.some((d) => d.accountNumber === prev)) return prev;
          const other = dir.find((d) => d.ownerUsername !== user.username) ?? dir[0];
          return other.accountNumber;
        });
      }
    } catch (err) {
      setBankError(
        err instanceof ApiError
          ? err
          : new ApiError({
              status: 0,
              message: t(
                'Failed to fetch banking accounts and ledger.',
                'Không thể tải danh sách tài khoản và lịch sử giao dịch.',
              ),
            }),
      );
    } finally {
      setLoadingBank(false);
    }
  }, [user, t]);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    (async () => {
      try {
        const [accs, dir, txs] = await Promise.all([
          apiRequest<AccountDto[]>('/api/bank/accounts'),
          apiRequest<DirectoryEntryDto[]>('/api/bank/accounts/directory'),
          apiRequest<TransactionDto[]>('/api/bank/transactions'),
        ]);
        if (cancelled) return;
        setAccounts(accs);
        setDirectory(dir);
        setTransactions(txs);
        setBankError(null);
        if (accs.length > 0) {
          setFromAccount((prev) =>
            accs.some((a) => a.accountNumber === prev) ? prev : accs[0].accountNumber,
          );
        }
        if (dir.length > 0) {
          setToAccount((prev) => {
            if (prev && dir.some((d) => d.accountNumber === prev)) return prev;
            const other = dir.find((d) => d.ownerUsername !== user.username) ?? dir[0];
            return other.accountNumber;
          });
        }
      } catch (err) {
        if (!cancelled) {
          setBankError(
            err instanceof ApiError
              ? err
              : new ApiError({ status: 0, message: 'Failed to fetch banking accounts and ledger.' }),
          );
        }
      } finally {
        if (!cancelled) setLoadingBank(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user]);

  const handleAuthSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setRegisterNotice(null);

    if (!username.trim() || !password) {
      setAuthError(
        new ApiError({
          status: 400,
          reasonCode: 'VALIDATION_ERROR',
          message: t('Username and password are required.', 'Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu.'),
        }),
      );
      return;
    }

    setAuthSubmitting(true);
    try {
      if (authTab === 'login') {
        await login(username.trim(), password);
      } else {
        const res = await register(username.trim(), password);
        setRegisterNotice(
          t(
            `Created account ${res.user.username} with starter account ${res.starterAccount.accountNumber} (${formatCurrency(res.starterAccount.balance, res.starterAccount.currency)}). Sign in below to activate a session.`,
            `Đã tạo tài khoản ${res.user.username} kèm tài khoản ngân hàng ${res.starterAccount.accountNumber} (${formatCurrency(res.starterAccount.balance, res.starterAccount.currency)}). Hãy đăng nhập bên dưới để khởi tạo phiên.`,
          ),
        );
        setUsername(res.user.username);
        setAuthTab('login');
      }
    } catch (err) {
      setAuthError(
        err instanceof ApiError
          ? err
          : new ApiError({ status: 0, message: t('Authentication request failed.', 'Yêu cầu xác thực thất bại.') }),
      );
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleTransfer = async (e: FormEvent) => {
    e.preventDefault();
    setTransferError(null);
    setReceipt(null);
    const errs: { amount?: string; accounts?: string } = {};

    const parsedAmount = Number(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      errs.amount = t('Enter a transfer amount greater than 0.00.', 'Nhập số tiền chuyển lớn hơn 0.00.');
    }
    if (!fromAccount || !toAccount || fromAccount === toAccount) {
      errs.accounts = t('Source and recipient accounts must be different.', 'Tài khoản nguồn và tài khoản nhận phải khác nhau.');
    }
    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setTransferring(true);
    try {
      const result = await apiRequest<TransferReceiptDto>('/api/bank/transfers', {
        method: 'POST',
        body: {
          fromAccountNumber: fromAccount,
          toAccountNumber: toAccount,
          amount: parsedAmount,
          note: note.trim() || undefined,
        },
      });
      setReceipt(result);
      setNote('');
      await loadBankingData();
    } catch (err) {
      setTransferError(
        err instanceof ApiError
          ? err
          : new ApiError({ status: 0, message: t('Transfer execution failed.', 'Thực hiện chuyển tiền thất bại.') }),
      );
    } finally {
      setTransferring(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('Banking Simulation', 'Ngân hàng Mô phỏng')}
        description={t(
          'Authenticate with session cookies, inspect safe cookie attributes, and execute atomic transfers under Production Layered Defense (Chain 4).',
          'Đăng nhập bằng session cookie, kiểm tra thuộc tính cookie an toàn và thực hiện chuyển tiền có bảo vệ đa lớp Production (Chain 4).',
        )}
        actions={
          user && (
            <button
              type="button"
              onClick={() => {
                void loadBankingData();
                void refreshCookiePolicy();
              }}
              className="soc-btn soc-btn-secondary"
            >
              <ArrowsClockwise size={16} weight="regular" />
              <span>{t('Refresh Ledger', 'Làm mới sổ cái')}</span>
            </button>
          )
        }
      />

      {!user ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <section className="lg:col-span-7 soc-panel p-5 space-y-5" aria-labelledby="auth-heading">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
              <h2 id="auth-heading" className="text-base font-semibold text-[var(--text-primary)]">
                {authTab === 'login'
                  ? t('Sign in to Simulated Bank', 'Đăng nhập Ngân hàng Mô phỏng')
                  : t('Register New Demo Account', 'Đăng ký Tài khoản Demo mới')}
              </h2>
              <div className="inline-flex rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('login');
                    setAuthError(null);
                  }}
                  className={`rounded px-3 py-1 text-xs font-medium cursor-pointer border-0 ${
                    authTab === 'login'
                      ? 'bg-[var(--accent)] text-white'
                      : 'bg-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {t('Sign In', 'Đăng nhập')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('register');
                    setAuthError(null);
                    setUsername('');
                    setPassword('');
                  }}
                  className={`rounded px-3 py-1 text-xs font-medium cursor-pointer border-0 ${
                    authTab === 'register'
                      ? 'bg-[var(--accent)] text-white'
                      : 'bg-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {t('Register', 'Đăng ký')}
                </button>
              </div>
            </div>

            {authTab === 'login' && (
              <div className="space-y-2">
                <p className="text-xs font-medium text-[var(--text-muted)]">
                  {t('Seeded demo credentials (click to populate form)', 'Tài khoản demo có sẵn (bấm để tự điền)')}
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {DEMO_ACCOUNTS.map((preset) => (
                    <button
                      key={preset.username}
                      type="button"
                      onClick={() => {
                        setUsername(preset.username);
                        setPassword(preset.password);
                        setAuthError(null);
                      }}
                      className="flex flex-col items-start rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-left hover:border-[var(--accent)] cursor-pointer transition-colors"
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <span className="font-mono-tabular text-xs font-semibold text-[var(--text-primary)]">
                          {preset.username}
                        </span>
                        <Badge tone={preset.role === 'ADMIN' ? 'accent' : 'muted'} mono>
                          {preset.role}
                        </Badge>
                      </div>
                      <span className="mt-0.5 text-xs text-[var(--text-muted)]">
                        {t(preset.noteEn, preset.noteVi)}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {registerNotice && (
              <div
                role="status"
                className="rounded-md border border-[var(--sem-allowed-border)] bg-[var(--sem-allowed-bg)] px-3.5 py-3 text-sm text-[var(--sem-allowed-fg)] flex items-start gap-2"
              >
                <CheckCircle size={18} weight="regular" className="shrink-0 mt-0.5" />
                <span className="text-[var(--text-primary)]">{registerNotice}</span>
              </div>
            )}

            {authError && (
              <ErrorBanner
                status={authError.status}
                reasonCode={authError.reasonCode}
                message={authError.message}
                correlationId={authError.correlationId}
              />
            )}

            <form onSubmit={handleAuthSubmit} className="space-y-4">
              <div>
                <label htmlFor="auth-username" className="soc-label">
                  {t('Username', 'Tên đăng nhập')}
                </label>
                <input
                  id="auth-username"
                  type="text"
                  autoComplete="username"
                  required
                  minLength={authTab === 'register' ? 3 : 1}
                  maxLength={32}
                  className="soc-input font-mono-tabular"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="alice"
                />
              </div>

              <div>
                <label htmlFor="auth-password" className="soc-label">
                  {t('Password', 'Mật khẩu')}
                </label>
                <input
                  id="auth-password"
                  type="password"
                  autoComplete={authTab === 'login' ? 'current-password' : 'new-password'}
                  required
                  minLength={authTab === 'register' ? 8 : 1}
                  maxLength={72}
                  className="soc-input font-mono-tabular"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={
                    authTab === 'register'
                      ? t('Minimum 8 characters', 'Tối thiểu 8 ký tự')
                      : t('Enter password', 'Nhập mật khẩu')
                  }
                />
              </div>

              <button
                type="submit"
                disabled={authSubmitting}
                className="soc-btn soc-btn-primary w-full sm:w-auto"
              >
                {authTab === 'login' ? (
                  <>
                    <SignIn size={16} weight="regular" />
                    <span>
                      {authSubmitting
                        ? t('Signing in...', 'Đang đăng nhập...')
                        : t('Sign in and issue session cookie', 'Đăng nhập và cấp cookie phiên')}
                    </span>
                  </>
                ) : (
                  <>
                    <UserPlus size={16} weight="regular" />
                    <span>
                      {authSubmitting
                        ? t('Creating account...', 'Đang tạo tài khoản...')
                        : t('Create demo account', 'Tạo tài khoản demo')}
                    </span>
                  </>
                )}
              </button>
            </form>
          </section>

          <CookieInspectorCard cookiePolicy={cookiePolicy} />
        </div>
      ) : (
        <>
          {bankError && (
            <ErrorBanner
              status={bankError.status}
              reasonCode={bankError.reasonCode}
              message={bankError.message}
              correlationId={bankError.correlationId}
            />
          )}

          <section aria-labelledby="accounts-heading" className="space-y-3">
            <h2 id="accounts-heading" className="text-sm font-semibold text-[var(--text-primary)]">
              {t(`Authenticated Accounts (${user.username})`, `Tài khoản đang đăng nhập (${user.username})`)}
            </h2>
            {loadingBank && accounts.length === 0 ? (
              <SkeletonCards count={2} />
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                {accounts.map((acc) => (
                  <div key={acc.id} className="soc-panel p-4 flex flex-col justify-between gap-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Bank size={18} weight="regular" className="text-[var(--accent)]" />
                        <span className="font-mono-tabular text-sm font-semibold text-[var(--text-primary)]">
                          {acc.accountNumber}
                        </span>
                      </div>
                      <Badge tone="allowed" mono>
                        {acc.status}
                      </Badge>
                    </div>
                    <div>
                      <div className="text-xs text-[var(--text-muted)]">
                        {t('Available Balance', 'Số dư khả dụng')}
                      </div>
                      <div className="font-mono-tabular text-2xl font-semibold text-[var(--text-primary)]">
                        {formatCurrency(acc.balance, acc.currency)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <section className="lg:col-span-7 soc-panel p-5 space-y-4" aria-labelledby="transfer-heading">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
                <div>
                  <h2 id="transfer-heading" className="text-base font-semibold text-[var(--text-primary)]">
                    {t('Production Layered Transfer', 'Chuyển tiền có bảo vệ đa lớp (Production)')}
                  </h2>
                  <p className="font-mono-tabular text-xs text-[var(--text-muted)]">
                    POST /api/bank/transfers (application/json, X-CSRF-TOKEN, Origin / Sec-Fetch-Site)
                  </p>
                </div>
                <Badge tone="allowed" mono>
                  {t('CHAIN 4 PROTECTED', 'BẢO VỆ CHAIN 4')}
                </Badge>
              </div>

              {transferError && (
                <ErrorBanner
                  status={transferError.status}
                  reasonCode={transferError.reasonCode}
                  message={transferError.message}
                  correlationId={transferError.correlationId}
                />
              )}

              {receipt && (
                <div
                  role="status"
                  className="rounded-md border border-[var(--sem-allowed-border)] bg-[var(--sem-allowed-bg)] p-3.5 text-xs space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 font-semibold text-[var(--sem-allowed-fg)]">
                      <CheckCircle size={16} weight="regular" />
                      <span>{t('Transfer Completed', 'Chuyển tiền thành công')}</span>
                    </div>
                    {receipt.securityEventId && (
                      <Link
                        to={`/inspector?eventId=${receipt.securityEventId}`}
                        className="font-mono-tabular text-[var(--accent)] no-underline hover:underline"
                      >
                        {t(`Inspect Event #${receipt.securityEventId}`, `Soi Event #${receipt.securityEventId}`)}
                      </Link>
                    )}
                  </div>
                  <div className="font-mono-tabular text-[var(--text-primary)]">
                    TX #{receipt.transactionId}: {receipt.fromAccountNumber} -&gt; {receipt.toAccountNumber} ({' '}
                    {formatCurrency(receipt.amount)}) | {t('Balance after:', 'Số dư sau GD:')}{' '}
                    {formatCurrency(receipt.fromBalanceAfter)}
                  </div>
                </div>
              )}

              <form onSubmit={handleTransfer} className="space-y-4" noValidate>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="transfer-from" className="soc-label">
                      {t('Source Account (Owned)', 'Tài khoản nguồn (của bạn)')}
                    </label>
                    <select
                      id="transfer-from"
                      className="soc-input font-mono-tabular"
                      value={fromAccount}
                      onChange={(e) => setFromAccount(e.target.value)}
                    >
                      {accounts.map((acc) => (
                        <option key={acc.id} value={acc.accountNumber}>
                          {acc.accountNumber} ({formatCurrency(acc.balance, acc.currency)})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="transfer-to" className="soc-label">
                      {t('Recipient Account (Directory)', 'Tài khoản nhận')}
                    </label>
                    <select
                      id="transfer-to"
                      className="soc-input font-mono-tabular"
                      value={toAccount}
                      onChange={(e) => setToAccount(e.target.value)}
                    >
                      {directory.map((d) => (
                        <option key={d.accountNumber} value={d.accountNumber}>
                          {d.accountNumber} ({d.ownerUsername})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {fieldErrors.accounts && (
                  <p className="text-xs text-[var(--sem-danger-fg)]" role="alert">
                    {fieldErrors.accounts}
                  </p>
                )}

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="transfer-amount" className="soc-label">
                      {t('Amount (USD)', 'Số tiền (USD)')}
                    </label>
                    <input
                      id="transfer-amount"
                      type="number"
                      min="0.01"
                      step="0.01"
                      className="soc-input font-mono-tabular"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                    />
                    {fieldErrors.amount && (
                      <p className="mt-1 text-xs text-[var(--sem-danger-fg)]" role="alert">
                        {fieldErrors.amount}
                      </p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="transfer-note" className="soc-label">
                      {t('Reference Note (Optional)', 'Nội dung chuyển tiền (tùy chọn)')}
                    </label>
                    <input
                      id="transfer-note"
                      type="text"
                      maxLength={255}
                      className="soc-input"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder={t('Monthly invoice settlement', 'Ví dụ: Thanh toán hóa đơn')}
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={transferring || accounts.length === 0}
                  className="soc-btn soc-btn-primary"
                >
                  <PaperPlaneTilt size={16} weight="regular" />
                  <span>
                    {transferring
                      ? t('Executing transfer...', 'Đang chuyển tiền...')
                      : t('Send Protected Transfer', 'Thực hiện chuyển tiền an toàn')}
                  </span>
                </button>
              </form>
            </section>

            <CookieInspectorCard cookiePolicy={cookiePolicy} />
          </div>

          <section className="soc-panel overflow-hidden" aria-labelledby="ledger-heading">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
              <h2 id="ledger-heading" className="text-sm font-semibold text-[var(--text-primary)]">
                {t('Account Transaction Ledger', 'Lịch sử giao dịch tài khoản')}
              </h2>
              <span className="font-mono-tabular text-xs text-[var(--text-muted)]">
                {transactions.length} {t('recorded', 'giao dịch')}
              </span>
            </div>

            {loadingBank && transactions.length === 0 ? (
              <SkeletonRows rows={4} />
            ) : transactions.length === 0 ? (
              <div className="p-4">
                <EmptyState
                  title={t('No transactions recorded for this user yet', 'Chưa có giao dịch nào cho tài khoản này')}
                  description={t(
                    'Submit a Production Layered Transfer above or run a lab transfer to record atomic ledger entries.',
                    'Hãy thực hiện chuyển tiền phía trên hoặc chạy thử trong Lab để ghi nhận giao dịch vào sổ cái.',
                  )}
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="soc-table">
                  <thead>
                    <tr>
                      <th>ID</th>
                      <th>{t('Timestamp', 'Thời gian')}</th>
                      <th>{t('From', 'Từ TK')}</th>
                      <th>{t('To', 'Đến TK')}</th>
                      <th>{t('Amount', 'Số tiền')}</th>
                      <th>{t('Initiated Via', 'Kênh thực hiện')}</th>
                      <th>{t('Event', 'Sự kiện')}</th>
                      <th>{t('Note', 'Ghi chú')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {transactions.map((tx) => {
                      const isVulnerable = tx.initiatedVia.includes('VULNERABLE');
                      return (
                        <tr key={tx.id}>
                          <td className="font-mono-tabular text-xs text-[var(--text-muted)]">#{tx.id}</td>
                          <td className="font-mono-tabular text-xs text-[var(--text-muted)]">
                            {formatTimestamp(tx.createdAt)}
                          </td>
                          <td className="font-mono-tabular text-xs text-[var(--text-primary)]">
                            {tx.fromAccountNumber}
                          </td>
                          <td className="font-mono-tabular text-xs text-[var(--text-primary)]">
                            {tx.toAccountNumber}
                          </td>
                          <td className="font-mono-tabular text-xs font-semibold text-[var(--text-primary)]">
                            {formatCurrency(tx.amount)}
                          </td>
                          <td>
                            <Badge tone={isVulnerable ? 'danger' : 'allowed'} mono>
                              {tx.initiatedVia}
                            </Badge>
                          </td>
                          <td className="font-mono-tabular text-xs">
                            {tx.securityEventId ? (
                              <Link
                                to={`/inspector?eventId=${tx.securityEventId}`}
                                className="text-[var(--accent)] no-underline hover:underline"
                              >
                                #{tx.securityEventId}
                              </Link>
                            ) : (
                              <span className="text-[var(--text-muted)]">—</span>
                            )}
                          </td>
                          <td className="max-w-xs truncate text-xs text-[var(--text-muted)]">
                            {tx.note || '—'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}

function CookieInspectorCard({
  cookiePolicy,
}: {
  cookiePolicy: ReturnType<typeof useAuth>['cookiePolicy'];
}) {
  const { t } = useI18n();
  return (
    <section
      className="lg:col-span-5 soc-panel p-5 space-y-4 h-fit"
      aria-labelledby="cookie-inspector-heading"
    >
      <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
        <div className="flex items-center gap-2">
          <Cookie size={18} weight="regular" className="text-[var(--sem-warn-fg)]" />
          <h2 id="cookie-inspector-heading" className="text-base font-semibold text-[var(--text-primary)]">
            {t('Cookie Attribute Inspector', 'Kiểm tra thuộc tính Cookie')}
          </h2>
        </div>
        <Badge tone="muted" mono>
          {t('SAFE METADATA ONLY', 'CHỈ METADATA AN TOÀN')}
        </Badge>
      </div>

      <dl className="grid grid-cols-2 gap-y-2.5 gap-x-4 text-xs">
        <dt className="text-[var(--text-muted)]">{t('Cookie Name', 'Tên Cookie')}</dt>
        <dd className="font-mono-tabular text-right text-[var(--text-primary)]">
          {cookiePolicy?.cookieName ?? 'JSESSIONID'}
        </dd>

        <dt className="text-[var(--text-muted)]">{t('Configured SameSite', 'Chế độ SameSite')}</dt>
        <dd className="text-right">
          <Badge
            tone={
              cookiePolicy?.configuredSameSite?.toLowerCase() === 'none'
                ? 'danger'
                : cookiePolicy?.configuredSameSite?.toLowerCase() === 'strict'
                  ? 'allowed'
                  : 'warn'
            }
            mono
          >
            {cookiePolicy?.configuredSameSite ?? 'Lax'}
          </Badge>
        </dd>

        <dt className="text-[var(--text-muted)]">HttpOnly</dt>
        <dd className="font-mono-tabular text-right text-[var(--sem-allowed-fg)]">
          {String(cookiePolicy?.httpOnly ?? true)}
        </dd>

        <dt className="text-[var(--text-muted)]">{t('Secure Flag Active', 'Cờ Secure đang bật')}</dt>
        <dd className="font-mono-tabular text-right text-[var(--text-primary)]">
          {String(cookiePolicy?.secureFlagActive ?? false)}
        </dd>

        <dt className="text-[var(--text-muted)]">Path</dt>
        <dd className="font-mono-tabular text-right text-[var(--text-primary)]">
          {cookiePolicy?.path ?? '/'}
        </dd>

        <dt className="text-[var(--text-muted)]">{t('Session Active', 'Phiên đang hoạt động')}</dt>
        <dd className="font-mono-tabular text-right text-[var(--text-primary)]">
          {String(cookiePolicy?.sessionActive ?? false)}
        </dd>

        <dt className="text-[var(--text-muted)]">{t('Session Timeout', 'Thời hạn phiên')}</dt>
        <dd className="font-mono-tabular text-right text-[var(--text-primary)]">
          {cookiePolicy?.maxInactiveIntervalSeconds ?? 1800}s
        </dd>
      </dl>

      <div className="soc-elevated p-3 text-xs text-[var(--text-muted)] space-y-1.5">
        <div className="flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
          <ShieldCheck size={15} weight="regular" className="text-[var(--sem-allowed-fg)]" />
          <span>{t('Zero raw cookie exposure', 'Không bao giờ lộ giá trị cookie thô')}</span>
        </div>
        <p>
          {t(
            'Because JSESSIONID is marked HttpOnly, client JavaScript cannot read its raw value. This inspector displays server-reported policy attributes from /api/auth/cookie-info only.',
            'Vì JSESSIONID có cờ HttpOnly nên JavaScript phía trình duyệt không thể đọc giá trị thô. Bảng này chỉ hiển thị metadata cấu hình an toàn từ /api/auth/cookie-info.',
          )}
        </p>
      </div>
    </section>
  );
}
