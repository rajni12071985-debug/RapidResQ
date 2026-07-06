/**
 * services/invoiceService.js
 * ------------------------------------------------------------
 * Generates a tax invoice PDF for a successful payment and assigns a
 * sequential, human-friendly invoice number (RRQ-INV-00001, …).
 *
 * The number is allocated with an atomic findOneAndUpdate on a tiny
 * Counter collection so concurrent payments never collide. The PDF is
 * streamed to disk under INVOICE_DIR (served via /uploads) and its URL
 * is returned for the client to download.
 *
 * pdfkit is required lazily so the module stays import-safe even if the
 * dependency isn't installed yet in some environments.
 * ------------------------------------------------------------
 */
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');

/* ---- Counter model (single-doc sequence generator) --------------- */
const counterSchema = new mongoose.Schema({
  _id: String,
  seq: { type: Number, default: 0 },
});
const Counter =
  mongoose.models.Counter || mongoose.model('Counter', counterSchema);

/** Atomically get the next value of a named sequence. */
const nextSequence = async (name) => {
  const doc = await Counter.findByIdAndUpdate(
    name,
    { $inc: { seq: 1 } },
    { new: true, upsert: true }
  );
  return doc.seq;
};

/** Allocate the next invoice number, e.g. "RRQ-INV-00042". */
const nextInvoiceNumber = async () => {
  const seq = await nextSequence('invoice');
  return `RRQ-INV-${String(seq).padStart(5, '0')}`;
};

/** Absolute path of the invoice directory (created on demand). */
const invoiceDir = () => {
  const dir = path.isAbsolute(process.env.INVOICE_DIR || '')
    ? process.env.INVOICE_DIR
    : path.join(__dirname, '..', process.env.INVOICE_DIR || 'uploads/invoices');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
};

const money = (n) => Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 });

/**
 * Render the invoice PDF for a payment.
 *
 * @param {Object} ctx
 * @param {Object} ctx.payment  the Payment document (with breakdown)
 * @param {Object} ctx.user     { name, email, phone }
 * @param {Object} [ctx.emergency] { type }
 * @returns {Promise<{invoiceNumber, url, filePath}>}
 */
const generateInvoice = async ({ payment, user, emergency }) => {
  const PDFDocument = require('pdfkit');

  const invoiceNumber = payment.invoiceNumber || (await nextInvoiceNumber());
  const dir = invoiceDir();
  const fileName = `${invoiceNumber}.pdf`;
  const filePath = path.join(dir, fileName);
  const url = `/uploads/invoices/${fileName}`;

  await new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 50 });
    const stream = fs.createWriteStream(filePath);
    stream.on('finish', resolve);
    stream.on('error', reject);
    doc.pipe(stream);

    const cur = payment.currency || 'INR';

    // ---- Header ----
    doc.fontSize(22).fillColor('#E11D2E').text('RapidResQ', { continued: true });
    doc.fillColor('#111').fontSize(12).text('  ·  Emergency Response', { align: 'left' });
    doc.moveDown(0.2);
    doc.fontSize(16).fillColor('#111').text('Tax Invoice');
    doc.moveDown(0.5);

    doc.fontSize(10).fillColor('#555');
    doc.text(`Invoice No:  ${invoiceNumber}`);
    doc.text(`Date:        ${new Date(payment.paymentDate || Date.now()).toLocaleString('en-IN')}`);
    if (payment.transactionId) doc.text(`Transaction: ${payment.transactionId}`);
    if (payment.orderId) doc.text(`Order:       ${payment.orderId}`);
    doc.text(`Method:      ${(payment.method || 'unknown').toUpperCase()}`);
    doc.text(`Status:      ${(payment.status || '').toUpperCase()}`);
    doc.moveDown(0.8);

    // ---- Billed to ----
    doc.fillColor('#111').fontSize(11).text('Billed To');
    doc.fontSize(10).fillColor('#555');
    doc.text(user?.name || 'Customer');
    if (user?.email) doc.text(user.email);
    if (user?.phone) doc.text(user.phone);
    if (emergency?.type) doc.text(`Emergency: ${emergency.type}`);
    doc.moveDown(0.8);

    // ---- Line items ----
    doc.fillColor('#111').fontSize(11).text('Charges');
    doc.moveDown(0.3);

    const left = 50;
    const right = 545;
    const drawRow = (label, amount, opts = {}) => {
      const y = doc.y;
      doc
        .fontSize(opts.bold ? 11 : 10)
        .fillColor(opts.bold ? '#111' : '#333')
        .text(label, left, y, { width: 380 });
      doc
        .fontSize(opts.bold ? 11 : 10)
        .fillColor(opts.bold ? '#111' : '#333')
        .text(`${cur} ${money(amount)}`, left, y, { width: right - left, align: 'right' });
      doc.moveDown(0.4);
    };

    (payment.breakdown || []).forEach((l) => {
      drawRow(l.hint ? `${l.label} (${l.hint})` : l.label, l.amount);
    });

    // Separator.
    doc.moveDown(0.2);
    doc.strokeColor('#ddd').moveTo(left, doc.y).lineTo(right, doc.y).stroke();
    doc.moveDown(0.4);

    drawRow('Total Paid', payment.amount, { bold: true });

    doc.moveDown(1.5);
    doc
      .fontSize(8)
      .fillColor('#888')
      .text(
        'This is a system-generated invoice. Final charges may vary depending on travel ' +
          'distance, waiting time, tolls, emergency type and provider policy. Thank you for ' +
          'using RapidResQ.',
        { align: 'left' }
      );

    doc.end();
  });

  return { invoiceNumber, url, filePath };
};

module.exports = { generateInvoice, nextInvoiceNumber };
