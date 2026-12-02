import { useEffect, useId, useRef, useState } from 'react';
import { Eye } from 'lucide-react';

interface ShopAttachmentViewProps {
  url: string;
  filename: string;
  marathi: boolean;
}

export default function ShopAttachmentView({ url, filename, marathi }: ShopAttachmentViewProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const [pdfUrl, setPdfUrl] = useState('');
  const [failed, setFailed] = useState(false);
  const isPdf = /\.pdf$/i.test(filename);

  useEffect(() => {
    if (!open || !isPdf) return;

    const request = new AbortController();
    let previewUrl = '';
    void (async () => {
      try {
        const response = await fetch(url, { signal: request.signal });
        if (!response.ok) throw new Error('Could not load attachment');
        const file = await response.blob();
        const signature = await file.slice(0, 5).text();
        if (signature !== '%PDF-') throw new Error('Invalid PDF');
        if (request.signal.aborted) return;
        previewUrl = URL.createObjectURL(file.slice(0, file.size, 'application/pdf'));
        setPdfUrl(previewUrl);
      } catch {
        if (!request.signal.aborted) setFailed(true);
      }
    })();

    return () => {
      request.abort();
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [open, isPdf, url]);

  const close = () => dialog.current?.close();

  return (
    <>
      <button type="button" className="btn btn-secondary btn-sm" onClick={() => {
        setFailed(false);
        setPdfUrl('');
        setOpen(true);
        dialog.current?.showModal();
      }}>
        <Eye size={13} /> {marathi ? 'पहा' : 'View'}
      </button>
      <dialog ref={dialog} aria-labelledby={titleId} onClose={() => setOpen(false)}
        className="shop-attachment-preview no-print">
        <div className="shop-attachment-preview-header">
          <strong id={titleId}>{filename}</strong>
          <button type="button" className="btn btn-secondary btn-sm" onClick={close}>
            {marathi ? 'बंद करा' : 'Close'}
          </button>
        </div>
        {open && (failed ? (
          <p role="alert">{marathi ? 'पूर्वावलोकन उपलब्ध नाही. फाइल डाउनलोड करा.' : 'Preview unavailable. Use Download to open the file.'}</p>
        ) : isPdf ? (
          pdfUrl ? <iframe src={pdfUrl} title={filename} /> : <p role="status">{marathi ? 'पूर्वावलोकन लोड होत आहे…' : 'Loading preview…'}</p>
        ) : (
          <img src={url} alt={filename} onError={() => setFailed(true)} />
        ))}
      </dialog>
    </>
  );
}
