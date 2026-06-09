import { PDFDocument, rgb, StandardFonts, PDFFont, PDFPage } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import QRCode from 'qrcode';
import { logger } from '../../../common/utils/logger';

// ============================================================
// PDF Generator Service
// Generates A4 COO certificates using pdf-lib (no browser needed)
// Embeds QR code, certificate header, field grid, footer
// ============================================================

export interface CertFieldData {
  certificateNo:        string;
  serialNo:             string;
  cooType:              string;
  issuedAt:             string;
  validFrom:            string;
  validTo?:             string;
  issuerName:           string;   // Tenant org name
  issuerAddress?:       string;
  exporterName:         string;
  exporterAddress?:     string;
  consigneeName:        string;
  consigneeAddress?:    string;
  originCountry?:       string;
  destinationCountry?:  string;
  transportMode?:       string;
  vesselFlight?:        string;
  portOfLoading?:       string;
  portOfDischarge?:     string;
  shipmentDate?:        string;
  goods?:               { description: string; hsCode?: string; quantity?: string; value?: string }[];
  remarks?:             string;
  signatoryName?:       string;
  signatoryTitle?:      string;
  qrConfig?:            { x: number; y: number; size: number };
}

// G1: Watermark configuration
export interface WatermarkConfig {
  text:     string;    // e.g. 'COPY', 'DRAFT', 'CANCELLED'
  opacity?: number;    // 0–1, default 0.08
  fontSize?: number;   // default 80
  color?:   [number, number, number];  // RGB 0-1 each
}

// A4 dimensions in points (72 pts/inch)
const A4 = { width: 595.28, height: 841.89 };
const MARGIN = 40;
const BRAND_COLOR = rgb(0.0, 0.27, 0.54);   // deep blue
const ACCENT_COLOR = rgb(0.0, 0.55, 0.85);
const GRID_LINE = rgb(0.8, 0.8, 0.8);
const TEXT_COLOR = rgb(0.1, 0.1, 0.1);
const LABEL_COLOR = rgb(0.45, 0.45, 0.45);

function cooTypeLabel(cooType: string): string {
  const map: Record<string, string> = {
    FORM_A:   'CERTIFICATE OF ORIGIN — FORM A (GSP)',
    FORM_D:   'CERTIFICATE OF ORIGIN — FORM D (AFTA)',
    FORM_E:   'CERTIFICATE OF ORIGIN — FORM E (ACFTA)',
    FORM_AI:  'CERTIFICATE OF ORIGIN — FORM AI (AIFTA)',
    CO_RCEP:  'CERTIFICATE OF ORIGIN (RCEP)',
    CO_GSP:   'CERTIFICATE OF ORIGIN (GSP)',
    CO_ACFTA: 'CERTIFICATE OF ORIGIN (ACFTA)',
    CO_ASFTA: 'CERTIFICATE OF ORIGIN (ASFTA)',
    CO_ICO:   'CERTIFICATE OF ORIGIN (ICO)',
    NON_PREF: 'NON-PREFERENTIAL CERTIFICATE OF ORIGIN',
    OTHER:    'CERTIFICATE OF ORIGIN',
  };
  return map[cooType] ?? 'CERTIFICATE OF ORIGIN';
}

async function buildQrBuffer(payload: string): Promise<Buffer> {
  return QRCode.toBuffer(payload, {
    width: 120,
    errorCorrectionLevel: 'H',
    margin: 1,
    color: { dark: '#000000', light: '#FFFFFF' },
  });
}

function drawLabeledField(
  page:   PDFPage,
  label:  string,
  value:  string,
  x:      number,
  y:      number,
  w:      number,
  boldFont: PDFFont,
  regFont:  PDFFont,
) {
  page.drawText(label.toUpperCase(), { x, y, size: 6.5, font: regFont, color: LABEL_COLOR });
  page.drawText(value || '—', { x, y: y - 11, size: 9, font: boldFont, color: TEXT_COLOR, maxWidth: w });
}

function drawHRule(page: PDFPage, y: number, x1 = MARGIN, x2 = A4.width - MARGIN) {
  page.drawLine({ start: { x: x1, y }, end: { x: x2, y }, thickness: 0.5, color: GRID_LINE });
}

class PdfGeneratorService {

  async generate(data: CertFieldData): Promise<Buffer> {
    const pdfDoc = await PDFDocument.create();
    pdfDoc.registerFontkit(fontkit);

    const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
    const regFont  = await pdfDoc.embedFont(StandardFonts.Helvetica);

    const page = pdfDoc.addPage([A4.width, A4.height]);
    let curY = A4.height - MARGIN;

    // ── 1. Top header bar ─────────────────────────────────────
    page.drawRectangle({
      x: 0, y: curY - 60, width: A4.width, height: 60,
      color: BRAND_COLOR,
    });
    page.drawText(cooTypeLabel(data.cooType), {
      x: MARGIN, y: curY - 36, size: 13, font: boldFont, color: rgb(1, 1, 1),
    });
    page.drawText(`Certificate No: ${data.certificateNo}`, {
      x: MARGIN, y: curY - 52, size: 8.5, font: regFont, color: rgb(0.85, 0.9, 1),
    });

    curY -= 70;

    // ── 2. Accent strip ───────────────────────────────────────
    page.drawRectangle({ x: 0, y: curY - 4, width: A4.width, height: 4, color: ACCENT_COLOR });
    curY -= 14;

    // ── 3. Issuer / Validity row ──────────────────────────────
    const col = (A4.width - MARGIN * 2) / 3;
    drawLabeledField(page, 'Issuing Authority', data.issuerName, MARGIN, curY, col, boldFont, regFont);
    drawLabeledField(page, 'Issue Date', new Date(data.issuedAt).toLocaleDateString('en-GB', { day:'2-digit', month:'short', year:'numeric' }), MARGIN + col, curY, col, boldFont, regFont);
    drawLabeledField(page, 'Valid From', new Date(data.validFrom).toLocaleDateString('en-GB', { day:'2-digit', month:'short', year:'numeric' }), MARGIN + col * 2, curY, col, boldFont, regFont);
    curY -= 32;
    drawHRule(page, curY);
    curY -= 14;

    // ── 4. Exporter / Consignee columns ───────────────────────
    const half = (A4.width - MARGIN * 2 - 10) / 2;
    drawLabeledField(page, 'Exporter / Producer', data.exporterName, MARGIN, curY, half, boldFont, regFont);
    if (data.exporterAddress) {
      page.drawText(data.exporterAddress, { x: MARGIN, y: curY - 22, size: 8, font: regFont, color: TEXT_COLOR, maxWidth: half });
    }
    drawLabeledField(page, 'Consignee', data.consigneeName, MARGIN + half + 10, curY, half, boldFont, regFont);
    if (data.consigneeAddress) {
      page.drawText(data.consigneeAddress, { x: MARGIN + half + 10, y: curY - 22, size: 8, font: regFont, color: TEXT_COLOR, maxWidth: half });
    }
    curY -= 50;
    drawHRule(page, curY);
    curY -= 14;

    // ── 5. Shipment details row ───────────────────────────────
    const q = (A4.width - MARGIN * 2) / 4;
    drawLabeledField(page, 'Origin Country', data.originCountry ?? '—', MARGIN,           curY, q, boldFont, regFont);
    drawLabeledField(page, 'Destination',    data.destinationCountry ?? '—', MARGIN + q,  curY, q, boldFont, regFont);
    drawLabeledField(page, 'Port of Loading', data.portOfLoading ?? '—', MARGIN + q * 2,  curY, q, boldFont, regFont);
    drawLabeledField(page, 'Port of Discharge', data.portOfDischarge ?? '—', MARGIN + q * 3, curY, q, boldFont, regFont);
    curY -= 32;
    drawHRule(page, curY);
    curY -= 14;

    drawLabeledField(page, 'Transport Mode', data.transportMode ?? '—', MARGIN,            curY, q, boldFont, regFont);
    drawLabeledField(page, 'Vessel / Flight', data.vesselFlight ?? '—', MARGIN + q,        curY, q, boldFont, regFont);
    drawLabeledField(page, 'Shipment Date', data.shipmentDate ?? '—', MARGIN + q * 2,      curY, q, boldFont, regFont);
    curY -= 32;
    drawHRule(page, curY);
    curY -= 12;

    // ── 6. Goods table ────────────────────────────────────────
    page.drawText('GOODS DESCRIPTION', { x: MARGIN, y: curY, size: 7.5, font: boldFont, color: BRAND_COLOR });
    curY -= 10;

    // Table header
    page.drawRectangle({ x: MARGIN, y: curY - 14, width: A4.width - MARGIN * 2, height: 14, color: rgb(0.93, 0.95, 0.98) });
    const colW = { desc: 220, hs: 80, qty: 90, val: 80 };
    page.drawText('Description of Goods',       { x: MARGIN + 4,                        y: curY - 10, size: 7, font: boldFont, color: BRAND_COLOR });
    page.drawText('HS Code',                    { x: MARGIN + colW.desc + 4,            y: curY - 10, size: 7, font: boldFont, color: BRAND_COLOR });
    page.drawText('Quantity',                   { x: MARGIN + colW.desc + colW.hs + 4, y: curY - 10, size: 7, font: boldFont, color: BRAND_COLOR });
    page.drawText('Value',                      { x: MARGIN + colW.desc + colW.hs + colW.qty + 4, y: curY - 10, size: 7, font: boldFont, color: BRAND_COLOR });
    curY -= 18;

    const goodsList = data.goods?.length ? data.goods : [{ description: 'As per attached packing list', hsCode: '', quantity: '', value: '' }];
    for (const item of goodsList.slice(0, 10)) {
      page.drawText(item.description ?? '—', { x: MARGIN + 4,                        y: curY - 9, size: 8, font: regFont, color: TEXT_COLOR, maxWidth: colW.desc - 8 });
      page.drawText(item.hsCode    ?? '—',  { x: MARGIN + colW.desc + 4,            y: curY - 9, size: 8, font: regFont, color: TEXT_COLOR });
      page.drawText(item.quantity  ?? '—',  { x: MARGIN + colW.desc + colW.hs + 4, y: curY - 9, size: 8, font: regFont, color: TEXT_COLOR });
      page.drawText(item.value     ?? '—',  { x: MARGIN + colW.desc + colW.hs + colW.qty + 4, y: curY - 9, size: 8, font: regFont, color: TEXT_COLOR });
      drawHRule(page, curY - 14, MARGIN, A4.width - MARGIN);
      curY -= 18;
    }
    curY -= 8;

    // ── 7. Remarks ────────────────────────────────────────────
    if (data.remarks) {
      drawHRule(page, curY);
      curY -= 12;
      page.drawText('REMARKS', { x: MARGIN, y: curY, size: 7.5, font: boldFont, color: BRAND_COLOR });
      curY -= 10;
      page.drawText(data.remarks, { x: MARGIN, y: curY, size: 8, font: regFont, color: TEXT_COLOR, maxWidth: A4.width - MARGIN * 2 - 140 });
      curY -= 14;
    }

    // ── 8. Signatory block ────────────────────────────────────
    const sigY = MARGIN + 90;
    drawHRule(page, sigY + 30);
    page.drawText('Authorised Signatory', { x: MARGIN, y: sigY + 20, size: 7.5, font: regFont, color: LABEL_COLOR });
    page.drawText(data.signatoryName  ?? data.issuerName,  { x: MARGIN, y: sigY + 8,  size: 9, font: boldFont, color: TEXT_COLOR });
    page.drawText(data.signatoryTitle ?? 'Issuing Officer', { x: MARGIN, y: sigY - 2, size: 8, font: regFont,  color: TEXT_COLOR });

    // ── 9. QR code ────────────────────────────────────────────
    const qrBuf  = await buildQrBuffer(data.qrCodeData ?? data.certificateNo);
    const qrImg  = await pdfDoc.embedPng(qrBuf);
    const qrSize = data.qrConfig?.size ?? 80;
    const qrX    = data.qrConfig?.x    ?? A4.width - MARGIN - qrSize;
    const qrY    = data.qrConfig?.y    ?? MARGIN + 10;
    page.drawImage(qrImg, { x: qrX, y: qrY, width: qrSize, height: qrSize });
    page.drawText('Scan to verify',  { x: qrX + 8, y: qrY - 10,  size: 7, font: regFont, color: LABEL_COLOR });

    // ── 10. Footer ────────────────────────────────────────────
    page.drawRectangle({ x: 0, y: 0, width: A4.width, height: MARGIN - 5, color: BRAND_COLOR });
    page.drawText(`Serial No: ${data.serialNo}  |  This certificate is electronically generated and valid without a physical seal.`, {
      x: MARGIN, y: 14, size: 6.5, font: regFont, color: rgb(0.85, 0.9, 1),
    });

    const pdfBytes = await pdfDoc.save();
    return Buffer.from(pdfBytes);
  }

  // ── Map CooApplication formData → CertFieldData ──────────────
  static mapFormData(
    app: any,
    certNo: string,
    serialNo: string,
    issuerName: string,
    templateQrConfig?: { x: number; y: number; size: number },
  ): CertFieldData {
    const fd = app.formData ?? {};
    return {
      certificateNo:       certNo,
      serialNo,
      cooType:             app.cooType,
      issuedAt:            new Date().toISOString(),
      validFrom:           new Date().toISOString(),
      validTo:             fd.expiry_date,
      issuerName,
      issuerAddress:       fd.issuer_address,
      exporterName:        fd.exporter_name   ?? fd.seller_name   ?? app.organization?.legalName ?? '—',
      exporterAddress:     fd.exporter_address ?? fd.seller_address,
      consigneeName:       fd.consignee_name   ?? fd.buyer_name   ?? '—',
      consigneeAddress:    fd.consignee_address ?? fd.buyer_address,
      originCountry:       fd.origin_country   ?? fd.country_of_origin,
      destinationCountry:  fd.destination_country ?? fd.destination,
      transportMode:       fd.transport_mode   ?? fd.mode_of_transport,
      vesselFlight:        fd.vessel_name      ?? fd.flight_no,
      portOfLoading:       fd.port_of_loading  ?? fd.port_of_export,
      portOfDischarge:     fd.port_of_discharge ?? fd.port_of_import,
      shipmentDate:        fd.shipment_date    ?? fd.date_of_shipment,
      goods:               Array.isArray(fd.goods) ? fd.goods : (Array.isArray(fd.items) ? fd.items : []),
      remarks:             fd.remarks          ?? fd.additional_remarks,
      signatoryName:       fd.signatory_name,
      signatoryTitle:      fd.signatory_title,
      qrConfig:            templateQrConfig,
      qrCodeData:          certNo,  // overridden by caller with full QR payload
    };
  }

  // ── G1: Apply diagonal watermark to existing PDF buffer ────────
  static async addWatermark(pdfBuffer: Buffer, config: WatermarkConfig): Promise<Buffer> {
    const pdfDoc  = await PDFDocument.load(pdfBuffer);
    const font    = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
    const text    = config.text    ?? 'COPY';
    const fontSize = config.fontSize ?? 80;
    const opacity  = config.opacity  ?? 0.08;
    const [r, g, b] = config.color ?? [0.6, 0.6, 0.6];

    for (const page of pdfDoc.getPages()) {
      const { width, height } = page.getSize();
      // Measure text to center it
      const textWidth = font.widthOfTextAtSize(text, fontSize);
      page.drawText(text, {
        x:        (width  - textWidth * 0.7) / 2,  // approximate centered
        y:        (height - fontSize)        / 2,
        size:     fontSize,
        font,
        color:    rgb(r, g, b),
        opacity,
        rotate:   { angle: 45, type: 'degrees' as any },
      });
    }

    const bytes = await pdfDoc.save();
    return Buffer.from(bytes);
  }
}

export const pdfGeneratorService = new PdfGeneratorService();
export { PdfGeneratorService };
