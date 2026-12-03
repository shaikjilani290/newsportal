import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { pool } from '../db';
import { storage } from '../storage/storage';
import { workerConfig } from '../config';

import { formatDate, latin, numberFormat } from './invoice-format';

export async function processInvoice(payload: Record<string, unknown>): Promise<Record<string, unknown>> {
  const invoiceId = String(payload.invoiceId ?? '');
  if (!invoiceId) throw new Error('invoiceId is required');
  const [invoiceRows] = await pool.query<import('mysql2').RowDataPacket[]>('SELECT id, tenant_id AS tenantId, payment_id AS paymentId, number, amount, gst_amount AS gstAmount, pdf_key AS pdfKey, created_at AS createdAt FROM invoices WHERE id = ?', [invoiceId]);
  if (!invoiceRows.length) throw new Error('Invoice not found');
  const invoice = invoiceRows[0] as { id: string; tenantId: string; paymentId: string | null; number: string; amount: number; gstAmount: number; pdfKey: string | null; createdAt: Date };

  const [tenantRows] = await pool.query<import('mysql2').RowDataPacket[]>('SELECT name, slug FROM tenants WHERE id = ?', [invoice.tenantId]);
  const tenantName = tenantRows.length ? String((tenantRows[0] as { name: string }).name) : 'Publication';
  const tenantSlug = tenantRows.length ? String((tenantRows[0] as { slug: string }).slug) : 'publication';

  let buyerName = 'Reader';
  let buyerEmail = '';
  if (invoice.paymentId) {
    const [buyerRows] = await pool.query<import('mysql2').RowDataPacket[]>('SELECT u.name, u.email FROM payments p LEFT JOIN users u ON u.id = p.user_id WHERE p.id = ?', [invoice.paymentId]);
    if (buyerRows.length) {
      buyerName = String((buyerRows[0] as { name: string | null }).name ?? 'Reader');
      buyerEmail = String((buyerRows[0] as { email: string | null }).email ?? '');
    }
  }

  const pdf = await PDFDocument.create();
  pdf.setTitle('Invoice ' + invoice.number);
  pdf.setAuthor(tenantName);
  const page = pdf.addPage([595.28, 841.89]);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const brand = rgb(0.72, 0.11, 0.11);
  const ink = rgb(0.12, 0.1, 0.09);

  page.drawRectangle({ x: 0, y: 761, width: 595.28, height: 80, color: brand });
  page.drawText(latin(tenantName, tenantSlug.toUpperCase()), { x: 48, y: 800, size: 20, font: bold, color: rgb(1, 1, 1) });
  page.drawText('DIGITAL SUBSCRIPTION INVOICE', { x: 48, y: 780, size: 10, font: regular, color: rgb(1, 0.93, 0.9) });

  page.drawText('Invoice no.', { x: 48, y: 720, size: 9, font: regular, color: rgb(0.4, 0.38, 0.36) });
  page.drawText(invoice.number, { x: 48, y: 704, size: 12, font: bold, color: ink });
  page.drawText('Issued on', { x: 330, y: 720, size: 9, font: regular, color: rgb(0.4, 0.38, 0.36) });
  page.drawText(formatDate(invoice.createdAt), { x: 330, y: 704, size: 12, font: bold, color: ink });

  page.drawText('Billed to', { x: 48, y: 660, size: 9, font: regular, color: rgb(0.4, 0.38, 0.36) });
  page.drawText(latin(buyerName, 'Reader').slice(0, 60), { x: 48, y: 644, size: 11, font: bold, color: ink });
  if (buyerEmail) page.drawText(buyerEmail.slice(0, 70), { x: 48, y: 630, size: 9, font: regular, color: ink });

  page.drawText('Sold by', { x: 330, y: 660, size: 9, font: regular, color: rgb(0.4, 0.38, 0.36) });
  page.drawText(latin(workerConfig.invoiceSeller.name, 'News Portal').slice(0, 40), { x: 330, y: 644, size: 11, font: bold, color: ink });
  page.drawText(latin(workerConfig.invoiceSeller.address, 'Hyderabad, India').slice(0, 48), { x: 330, y: 630, size: 9, font: regular, color: ink });
  page.drawText('GSTIN: ' + workerConfig.invoiceSeller.gstin, { x: 330, y: 616, size: 9, font: regular, color: ink });

  page.drawLine({ start: { x: 48, y: 590 }, end: { x: 547, y: 590 }, thickness: 1, color: rgb(0.85, 0.82, 0.78) });
  page.drawText('Description', { x: 48, y: 572, size: 9, font: bold, color: rgb(0.4, 0.38, 0.36) });
  page.drawText('Amount', { x: 470, y: 572, size: 9, font: bold, color: rgb(0.4, 0.38, 0.36) });
  page.drawText('Premium digital subscription access', { x: 48, y: 548, size: 10, font: regular, color: ink });
  page.drawText(numberFormat(invoice.amount), { x: 470, y: 548, size: 10, font: regular, color: ink });

  const taxable = invoice.amount - invoice.gstAmount;
  const lines: Array<[string, string, boolean]> = [
    ['Taxable value', numberFormat(taxable), false],
    ['GST (' + workerConfig.invoiceGstPercent + '%)', numberFormat(invoice.gstAmount), false],
    ['Total paid', numberFormat(invoice.amount), true],
  ];
  let y = 510;
  for (const [label, value, emphasis] of lines) {
    page.drawText(label, { x: 330, y, size: emphasis ? 12 : 10, font: emphasis ? bold : regular, color: ink });
    page.drawText(value, { x: 470, y, size: emphasis ? 12 : 10, font: emphasis ? bold : regular, color: ink });
    y -= emphasis ? 26 : 18;
  }

  page.drawText('Payment received in full. Prices are inclusive of GST.', { x: 48, y: 380, size: 9, font: regular, color: rgb(0.4, 0.38, 0.36) });
  page.drawText('This is a computer-generated invoice and does not require a signature.', { x: 48, y: 364, size: 9, font: regular, color: rgb(0.4, 0.38, 0.36) });
  page.drawText('Invoice ' + invoice.number, { x: 48, y: 60, size: 8, font: regular, color: rgb(0.55, 0.53, 0.5) });

  const bytes = Buffer.from(await pdf.save());
  const key = 'tenants/' + invoice.tenantId + '/invoices/' + invoice.number.replace(/[^A-Za-z0-9-]+/g, '_') + '.pdf';
  await storage.put(key, bytes, { contentType: 'application/pdf', cacheControl: 'private, no-store' });
  await pool.execute("UPDATE invoices SET pdf_key = ?, status = 'issued', updated_at = UTC_TIMESTAMP(6) WHERE id = ?", [key, invoiceId]);
  return { invoiceId, key, bytes: bytes.length };
}