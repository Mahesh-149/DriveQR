export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '');

export const UPI_ID_REGEX = /^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64}$/;

export function isValidUpiId(value: string): boolean {
  return UPI_ID_REGEX.test(value.trim());
}

export function formatInr(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(date);
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });

  if (response.status === 204) {
    return undefined as T;
  }

  const contentType = response.headers.get('content-type') ?? '';
  const data = contentType.includes('application/json') ? await response.json() : null;

  if (!response.ok) {
    const message =
      (data && typeof data.message === 'string' && data.message) ||
      `Request failed with status ${response.status}`;
    throw new Error(message);
  }

  return data as T;
}

export const driveQrApi = {
  buildQrImageUrl: (params: {
    upiId: string;
    payeeName: string;
    amount: number;
    note?: string | null;
    txnRef?: string;
    size?: number;
    download?: boolean;
  }): string => {
    const query = new URLSearchParams({
      upiId: params.upiId,
      payeeName: params.payeeName,
      amount: params.amount.toFixed(2),
      size: String(params.size ?? 300),
    });
    if (params.note) query.set('note', params.note);
    if (params.txnRef) query.set('txnRef', params.txnRef);
    if (params.download) query.set('download', 'true');
    return `${API_BASE_URL}/api/qr/image?${query.toString()}`;
  },

  listArchitectureFiles: (): Promise<{files: string[]}> =>
    request<{files: string[]}>('/api/architecture/files'),

  getArchitectureFile: (filePath: string): Promise<{path: string; content: string}> =>
    request<{path: string; content: string}>(`/api/architecture/file?path=${encodeURIComponent(filePath)}`),
};
