import { isAxiosError } from 'axios';

export function shopBillError(error: unknown, action: string) {
  if (!isAxiosError(error)) return error instanceof Error ? `${action}: ${error.message}` : action;
  if (!error.response) return `${action}. The server could not be reached.`;
  const { status, data } = error.response;
  if (status === 413) return `${action}. The attachment exceeds the upload limit.`;
  if (typeof data?.detail === 'string') return data.detail;
  if (Array.isArray(data?.detail)) {
    const messages = data.detail.map(({ loc, msg }: { loc?: (string | number)[]; msg?: string }) => {
      const field = loc?.slice(1).map(part => typeof part === 'number' ? part + 1 : part.replace(/_/g, ' ')).join(' → ');
      return [field, msg].filter(Boolean).join(': ');
    }).filter(Boolean);
    if (messages.length) return messages.join(' · ');
  }
  return `${action} (HTTP ${status}).`;
}
