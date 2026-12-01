export type ShareResult = 'shared' | 'downloaded' | 'cancelled' | 'blocked';

export function pdfFileName(title: string, now: Date = new Date()): string {
  const safe =
    title
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-zA-Z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .toLowerCase() || 'nyomtatas';
  const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  return `${safe}-${date}.pdf`;
}

/**
 * Opens the system share sheet (which offers "Print") or downloads the file when sharing
 * files is not supported. Returns 'blocked' when the browser refused because the tap that
 * started it has expired; the caller then asks the user to tap again.
 */
export async function sharePdf(bytes: Uint8Array, fileName: string): Promise<ShareResult> {
  const file = new File([bytes], fileName, { type: 'application/pdf' });
  if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: fileName });
      return 'shared';
    } catch (e) {
      const name = (e as DOMException).name;
      if (name === 'AbortError') return 'cancelled';
      if (name === 'NotAllowedError') return 'blocked';
      throw e;
    }
  }
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return 'downloaded';
}
