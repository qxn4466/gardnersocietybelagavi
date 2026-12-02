import { useEffect, useRef, useState } from 'react';

type BillAction = 'view' | 'print' | 'download';

async function downloadBill(element: HTMLElement, filename: string) {
  const [{ default: render }, { jsPDF }] = await Promise.all([import('html2canvas'), import('jspdf')]);
  await document.fonts.ready;
  const bounds = element.getBoundingClientRect();
  const canvas = await render(element, { backgroundColor: '#ffffff', scale: 2 });
  const pdf = new jsPDF({ format: 'a4', unit: 'mm', compress: true });
  const margin = 10;
  const width = pdf.internal.pageSize.getWidth() - 2 * margin;
  const maxHeight = Math.floor((pdf.internal.pageSize.getHeight() - 2 * margin) * canvas.width / width);
  const scale = canvas.height / bounds.height;
  const rowEnds = Array.from(element.querySelectorAll('tbody tr, tfoot tr'), row =>
    Math.round((row.getBoundingClientRect().bottom - bounds.top) * scale)
  );
  const page = document.createElement('canvas');
  page.width = canvas.width;
  const ctx = page.getContext('2d');
  if (!ctx || !canvas.width || !canvas.height || maxHeight < 1) throw new Error('The bill preview could not be rendered.');

  for (let start = 0; start < canvas.height;) {
    const limit = Math.min(start + maxHeight, canvas.height);
    const rowEnd = rowEnds.filter(end => end > start + maxHeight / 3 && end <= limit).pop();
    const end = limit === canvas.height ? limit : rowEnd ?? limit;
    page.height = end - start;
    ctx.drawImage(canvas, 0, start, canvas.width, page.height, 0, 0, canvas.width, page.height);
    if (start > 0) pdf.addPage();
    pdf.addImage(page.toDataURL('image/png'), 'PNG', margin, margin, width, page.height * width / page.width);
    start = end;
  }
  pdf.save(filename);
}

export function useShopBillDocument<T>(filenameFor: (bill: T) => string) {
  const [bill, setBill] = useState<T | null>(null);
  const [action, setAction] = useState<BillAction>('view');
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState('');
  const element = useRef<HTMLDivElement>(null);
  const activeAction = useRef(false);

  const open = (selected: T, nextAction: BillAction = 'view') => {
    setDownloadError('');
    setBill(selected);
    setAction(nextAction);
  };

  const close = () => {
    if (!activeAction.current) setBill(null);
  };

  useEffect(() => {
    if (!bill || action === 'view' || !element.current || activeAction.current) return;
    const content = element.current;
    const callback = requestAnimationFrame(async () => {
      activeAction.current = true;
      setAction('view');
      try {
        if (action === 'print') {
          window.print();
        } else {
          setDownloading(true);
          setDownloadError('');
          await downloadBill(content, filenameFor(bill));
        }
      } catch (error) {
        setDownloadError(error instanceof Error ? error.message : 'Could not prepare the bill document.');
      } finally {
        activeAction.current = false;
        setDownloading(false);
      }
    });
    return () => cancelAnimationFrame(callback);
  }, [action, bill, filenameFor]);

  return { bill, element, open, close, setAction, downloading, downloadError };
}
