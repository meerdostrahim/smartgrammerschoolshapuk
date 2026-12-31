import fs from "node:fs/promises";
import path from "node:path";
import { eq } from "drizzle-orm";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFImage, type PDFPage, type RGB } from "pdf-lib";
import { db } from "@/db";
import { uploads } from "@/db/schema";
import { formatDate, money, type GradingRule, type SchoolSettings } from "./utils";

const NAVY = rgb(1 / 255, 22 / 255, 88 / 255);
const NAVY_SOFT = rgb(6 / 255, 31 / 255, 98 / 255);
const GOLD = rgb(244 / 255, 191 / 255, 16 / 255);
const DARK = rgb(23 / 255, 33 / 255, 58 / 255);
const GREY = rgb(0.42, 0.46, 0.55);
const LIGHT = rgb(0.965, 0.973, 0.988);
const BORDER = rgb(0.898, 0.914, 0.949);
const WHITE = rgb(1, 1, 1);
const GREEN = rgb(0.24, 0.62, 0.14);
const ORANGE = rgb(0.72, 0.36, 0.05);
const RED = rgb(0.72, 0.13, 0.13);

const PAGE_W = 595.28;
const PAGE_H = 841.89;
const MARGIN = 40;
const CONTENT_W = PAGE_W - MARGIN * 2;

type Fonts = { bold: PDFFont; regular: PDFFont; italic: PDFFont };

export function clean(value: unknown): string {
  return String(value ?? "")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u2022/g, "-")
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function fit(text: unknown, font: PDFFont, size: number, maxWidth: number): string {
  let t = clean(text);
  if (font.widthOfTextAtSize(t, size) <= maxWidth) return t;
  while (t.length > 1 && font.widthOfTextAtSize(`${t}...`, size) > maxWidth) t = t.slice(0, -1);
  return `${t}...`;
}

async function createDoc(title: string) {
  const doc = await PDFDocument.create();
  doc.setTitle(title);
  doc.setAuthor("Smart Grammar School Sub Campus Shapuk");
  doc.setCreator("SGST School Management System");
  const fonts: Fonts = {
    bold: await doc.embedFont(StandardFonts.HelveticaBold),
    regular: await doc.embedFont(StandardFonts.Helvetica),
    italic: await doc.embedFont(StandardFonts.HelveticaOblique),
  };
  return { doc, fonts };
}

async function loadLogoImage(doc: PDFDocument, logoUrl: string | undefined): Promise<PDFImage | null> {
  try {
    let bytes: Uint8Array | null = null;
    let isPng = true;
    if (logoUrl && logoUrl.startsWith("/api/uploads/")) {
      const id = Number(logoUrl.split("/").pop());
      if (Number.isFinite(id)) {
        const rows = await db.select().from(uploads).where(eq(uploads.id, id)).limit(1);
        if (rows[0]) {
          bytes = new Uint8Array(Buffer.from(rows[0].data, "base64"));
          isPng = !/jpe?g/i.test(rows[0].mimeType);
        }
      }
    }
    if (!bytes) {
      const rel = (logoUrl && logoUrl.startsWith("/") ? logoUrl : "/branding/school-logo.png").replace(/^\//, "");
      const buf = await fs.readFile(path.join(process.cwd(), "public", rel));
      bytes = new Uint8Array(buf);
      isPng = !/\.jpe?g$/i.test(rel);
    }
    return isPng ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
  } catch (err) {
    console.error("[pdf] unable to embed school logo", err);
    return null;
  }
}

type HeaderOpts = { title: string; subtitle?: string; right?: string[] };

function drawHeader(
  page: PDFPage,
  fonts: Fonts,
  logo: PDFImage | null,
  school: SchoolSettings,
  opts: HeaderOpts,
): number {
  const bandH = 104;
  page.drawRectangle({ x: 0, y: PAGE_H - bandH, width: PAGE_W, height: bandH, color: NAVY });
  page.drawRectangle({ x: 0, y: PAGE_H - bandH, width: PAGE_W, height: 4, color: GOLD });
  page.drawRectangle({ x: 0, y: PAGE_H - bandH, width: 6, height: bandH, color: GOLD });

  if (logo) {
    page.drawRectangle({ x: MARGIN - 6, y: PAGE_H - 92, width: 76, height: 76, color: WHITE });
    page.drawImage(logo, { x: MARGIN - 1, y: PAGE_H - 87, width: 66, height: 66 });
  }

  const textX = logo ? MARGIN + 84 : MARGIN;
  page.drawText(fit(school.name, fonts.bold, 15, 380), {
    x: textX,
    y: PAGE_H - 40,
    size: 15,
    font: fonts.bold,
    color: WHITE,
  });
  page.drawText(fit(school.address, fonts.regular, 8, 380), {
    x: textX,
    y: PAGE_H - 55,
    size: 8,
    font: fonts.regular,
    color: rgb(0.78, 0.84, 0.95),
  });
  page.drawText(fit(`Tel: ${school.phone}  |  ${school.email}`, fonts.regular, 8, 380), {
    x: textX,
    y: PAGE_H - 67,
    size: 8,
    font: fonts.regular,
    color: rgb(0.78, 0.84, 0.95),
  });
  page.drawText(fit(opts.title, fonts.bold, 11, 300), {
    x: textX,
    y: PAGE_H - 88,
    size: 11,
    font: fonts.bold,
    color: GOLD,
  });

  if (opts.right?.length) {
    let y = PAGE_H - 40;
    for (const line of opts.right) {
      const width = fonts.bold.widthOfTextAtSize(clean(line), 9);
      page.drawText(fit(line, fonts.bold, 9, 220), {
        x: PAGE_W - MARGIN - Math.min(width, 220),
        y,
        size: 9,
        font: fonts.bold,
        color: WHITE,
      });
      y -= 14;
    }
  }

  const barY = PAGE_H - bandH - 22;
  page.drawRectangle({ x: 0, y: barY, width: PAGE_W, height: 18, color: LIGHT });
  page.drawLine({
    start: { x: 0, y: barY },
    end: { x: PAGE_W, y: barY },
    thickness: 0.8,
    color: BORDER,
  });
  page.drawText(fit(opts.subtitle ?? school.motto, fonts.regular, 8.5, CONTENT_W), {
    x: MARGIN,
    y: barY + 5.5,
    size: 8.5,
    font: fonts.regular,
    color: NAVY,
  });
  return barY - 24;
}

function drawFooter(page: PDFPage, fonts: Fonts, school: SchoolSettings, note: string, pageNo?: string) {
  page.drawLine({
    start: { x: MARGIN, y: 42 },
    end: { x: PAGE_W - MARGIN, y: 42 },
    thickness: 0.8,
    color: BORDER,
  });
  page.drawText(fit(note, fonts.regular, 7.5, CONTENT_W - 60), {
    x: MARGIN,
    y: 30,
    size: 7.5,
    font: fonts.regular,
    color: GREY,
  });
  if (pageNo) {
    page.drawText(pageNo, { x: PAGE_W - MARGIN - 40, y: 30, size: 7.5, font: fonts.bold, color: NAVY });
  }
}

type GridItem = { label: string; value: string };

function drawInfoGrid(
  page: PDFPage,
  fonts: Fonts,
  x: number,
  y: number,
  width: number,
  items: GridItem[],
  cols = 2,
  rowH = 17,
  fontSize = 8.8,
): number {
  const colW = width / cols;
  items.forEach((item, index) => {
    const col = index % cols;
    const row = Math.floor(index / cols);
    const cx = x + col * colW;
    const cy = y - row * rowH;
    page.drawText(fit(item.label, fonts.regular, 7.4, colW - 60), {
      x: cx,
      y: cy,
      size: 7.4,
      font: fonts.regular,
      color: GREY,
    });
    page.drawText(fit(item.value || "-", fonts.bold, fontSize, colW - 78), {
      x: cx + 72,
      y: cy,
      size: fontSize,
      font: fonts.bold,
      color: DARK,
    });
  });
  const rows = Math.ceil(items.length / cols);
  return y - rows * rowH;
}

type Align = "left" | "right" | "center";

function drawTable(
  page: PDFPage,
  fonts: Fonts,
  opts: {
    x: number;
    y: number;
    widths: number[];
    header: string[];
    rows: (string | number)[][];
    fontSize?: number;
    align?: Align[];
    rowHeight?: number;
    emptyText?: string;
  },
): number {
  const fontSize = opts.fontSize ?? 8.4;
  const rowHeight = opts.rowHeight ?? 18;
  const totalW = opts.widths.reduce((a, b) => a + b, 0);
  let y = opts.y;

  page.drawRectangle({ x: opts.x, y: y - rowHeight, width: totalW, height: rowHeight, color: NAVY });
  let cx = opts.x;
  opts.header.forEach((cell, i) => {
    const align = opts.align?.[i] ?? "left";
    const text = fit(cell, fonts.bold, fontSize, opts.widths[i] - 8);
    const tw = fonts.bold.widthOfTextAtSize(text, fontSize);
    const tx = align === "right" ? cx + opts.widths[i] - 5 - tw : align === "center" ? cx + (opts.widths[i] - tw) / 2 : cx + 5;
    page.drawText(text, { x: tx, y: y - rowHeight + 5.5, size: fontSize, font: fonts.bold, color: WHITE });
    cx += opts.widths[i];
  });
  y -= rowHeight;

  const rows = opts.rows.length ? opts.rows : [[opts.emptyText ?? "No records", ...Array(opts.header.length - 1).fill("")]];
  rows.forEach((row, rIdx) => {
    if (rIdx % 2 === 1) {
      page.drawRectangle({ x: opts.x, y: y - rowHeight, width: totalW, height: rowHeight, color: LIGHT });
    }
    let x = opts.x;
    row.forEach((cell, i) => {
      const align = opts.align?.[i] ?? "left";
      const text = fit(cell, fonts.regular, fontSize, opts.widths[i] - 8);
      const tw = fonts.regular.widthOfTextAtSize(text, fontSize);
      const tx = align === "right" ? x + opts.widths[i] - 5 - tw : align === "center" ? x + (opts.widths[i] - tw) / 2 : x + 5;
      page.drawText(text, { x: tx, y: y - rowHeight + 5.5, size: fontSize, font: fonts.regular, color: DARK });
      x += opts.widths[i];
    });
    page.drawLine({
      start: { x: opts.x, y: y - rowHeight },
      end: { x: opts.x + totalW, y: y - rowHeight },
      thickness: 0.6,
      color: BORDER,
    });
    y -= rowHeight;
  });

  page.drawRectangle({
    x: opts.x,
    y,
    width: totalW,
    height: opts.y - y,
    borderColor: BORDER,
    borderWidth: 0.8,
  });
  return y;
}

function statusColor(status: string): RGB {
  const s = status.toLowerCase();
  if (s === "paid" || s === "approved" || s === "pass" || s === "active") return GREEN;
  if (s === "unpaid" || s === "pending" || s === "issued" || s === "partial") return ORANGE;
  if (s === "overdue" || s === "rejected" || s === "fail" || s === "cancelled") return RED;
  return NAVY;
}

/* ------------------------------------------------------------------ */
/* FEE CHALLAN                                                         */
/* ------------------------------------------------------------------ */

export type ChallanPdfData = {
  challanNo: string;
  serialNo: string;
  issueDate: string;
  dueDate: string | null;
  status: string;
  feeMonth: string;
  sessionName?: string | null;
  tuitionFee: number;
  admissionFee: number;
  examinationFee: number;
  otherCharges: number;
  otherChargesLabel?: string | null;
  totalAmount: number;
  paidAmount: number;
  studentName: string;
  rollNo: string;
  fatherName: string;
  className: string;
  sectionName: string;
};

function drawChallanCopy(
  page: PDFPage,
  fonts: Fonts,
  logo: PDFImage | null,
  school: SchoolSettings,
  data: ChallanPdfData,
  yTop: number,
  copyLabel: string,
) {
  const x = MARGIN;
  const w = CONTENT_W;

  page.drawRectangle({ x, y: yTop - 26, width: w, height: 26, color: NAVY_SOFT });
  page.drawRectangle({ x, y: yTop - 26, width: 4, height: 26, color: GOLD });
  if (logo) page.drawImage(logo, { x: x + 8, y: yTop - 23, width: 20, height: 20 });
  page.drawText("FEE CHALLAN", { x: x + 34, y: yTop - 17, size: 10, font: fonts.bold, color: WHITE });
  page.drawText(fit(copyLabel, fonts.bold, 8.5, 160), {
    x: x + 110,
    y: yTop - 17,
    size: 8.5,
    font: fonts.bold,
    color: GOLD,
  });
  const rightText = `Challan No: ${data.challanNo}   |   Serial: ${data.serialNo}`;
  page.drawText(rightText, {
    x: x + w - 8 - fonts.bold.widthOfTextAtSize(rightText, 8.5),
    y: yTop - 17,
    size: 8.5,
    font: fonts.bold,
    color: WHITE,
  });

  let y = yTop - 44;
  y = drawInfoGrid(
    page,
    fonts,
    x + 8,
    y,
    w - 16,
    [
      { label: "Student Name", value: data.studentName },
      { label: "Roll Number", value: data.rollNo },
      { label: "Father Name", value: data.fatherName },
      { label: "Class / Section", value: `${data.className} / ${data.sectionName}` },
      { label: "Fee Month", value: data.feeMonth },
      { label: "Academic Session", value: data.sessionName ?? "-" },
      { label: "Issue Date", value: formatDate(data.issueDate) },
      { label: "Due Date", value: formatDate(data.dueDate) },
    ],
    2,
    16,
    8.6,
  );

  const rows: (string | number)[][] = [
    ["Tuition Fee", money(data.tuitionFee)],
    ["Admission Fee", money(data.admissionFee)],
    ["Examination Fee", money(data.examinationFee)],
    [`Other Charges${data.otherChargesLabel ? ` (${data.otherChargesLabel})` : ""}`, money(data.otherCharges)],
    ["Total Payable", money(data.totalAmount)],
    ["Already Paid", money(data.paidAmount)],
    ["Balance Due", money(Math.max(data.totalAmount - data.paidAmount, 0))],
  ];
  const bottom = drawTable(page, fonts, {
    x: x + 8,
    y: y - 4,
    widths: [w - 168, 160],
    header: ["Fee Description", "Amount"],
    rows,
    fontSize: 8.4,
    rowHeight: 16,
    align: ["left", "right"],
  });

  const stamp = data.status.toUpperCase();
  const stampW = fonts.bold.widthOfTextAtSize(stamp, 11) + 18;
  page.drawRectangle({
    x: x + w - stampW - 8,
    y: bottom - 28,
    width: stampW,
    height: 20,
    borderColor: statusColor(data.status),
    borderWidth: 1.4,
    color: WHITE,
  });
  page.drawText(stamp, {
    x: x + w - stampW,
    y: bottom - 22,
    size: 11,
    font: fonts.bold,
    color: statusColor(data.status),
  });

  page.drawText("Depositor Signature: ______________________", {
    x: x + 8,
    y: bottom - 22,
    size: 8,
    font: fonts.regular,
    color: GREY,
  });
  page.drawText("Authorised Officer: ______________________", {
    x: x + 210,
    y: bottom - 22,
    size: 8,
    font: fonts.regular,
    color: GREY,
  });

  page.drawRectangle({
    x,
    y: bottom - 40,
    width: w,
    height: yTop - bottom + 40,
    borderColor: BORDER,
    borderWidth: 0.8,
  });
  return bottom - 40;
}

export async function buildChallanPdf(data: ChallanPdfData, school: SchoolSettings): Promise<Uint8Array> {
  const { doc, fonts } = await createDoc(`Fee Challan ${data.challanNo}`);
  const logo = await loadLogoImage(doc, school.logoUrl);
  const page = doc.addPage([PAGE_W, PAGE_H]);
  const startY = drawHeader(page, fonts, logo, school, {
    title: "FEE CHALLAN / DEPOSIT SLIP",
    subtitle: `Fee Month: ${data.feeMonth}   |   Due Date: ${formatDate(data.dueDate)}   |   Status: ${data.status}`,
    right: [`Challan No: ${data.challanNo}`, `Serial No: ${data.serialNo}`],
  });

  drawChallanCopy(page, fonts, logo, school, data, startY, "STUDENT COPY");
  drawFooter(
    page,
    fonts,
    school,
    "This is a computer generated challan. Please deposit before the due date and retain the student copy as proof of payment.",
  );
  return doc.save();
}

/* ------------------------------------------------------------------ */
/* RESULT CARD                                                         */
/* ------------------------------------------------------------------ */

export type ResultPdfData = {
  examName: string;
  examDate: string | null;
  sessionName: string | null;
  studentName: string;
  rollNo: string;
  fatherName: string;
  className: string;
  sectionName: string;
  totalMarks: number;
  obtainedMarks: number;
  percentage: number;
  grade: string;
  status: string;
  remarks: string | null;
  subjects: { subjectName: string; totalMarks: number; obtainedMarks: number; grade: string | null }[];
  grading: GradingRule[];
};

export async function buildResultCardPdf(data: ResultPdfData, school: SchoolSettings): Promise<Uint8Array> {
  const { doc, fonts } = await createDoc(`Result Card - ${data.studentName}`);
  const logo = await loadLogoImage(doc, school.logoUrl);
  const page = doc.addPage([PAGE_W, PAGE_H]);
  let y = drawHeader(page, fonts, logo, school, {
    title: "STUDENT RESULT CARD / STATEMENT OF MARKS",
    subtitle: `${data.examName}   |   Session: ${data.sessionName ?? "-"}   |   Result: ${data.status}`,
    right: [`Exam Date: ${formatDate(data.examDate)}`, `Issued: ${formatDate(new Date())}`],
  });

  y = drawInfoGrid(
    page,
    fonts,
    MARGIN,
    y,
    CONTENT_W,
    [
      { label: "Student Name", value: data.studentName },
      { label: "Roll Number", value: data.rollNo },
      { label: "Father Name", value: data.fatherName },
      { label: "Class / Section", value: `${data.className} / ${data.sectionName}` },
      { label: "Examination", value: data.examName },
      { label: "Academic Session", value: data.sessionName ?? "-" },
    ],
    2,
    18,
    9.2,
  );

  y -= 6;
  y = drawTable(page, fonts, {
    x: MARGIN,
    y,
    widths: [215, 80, 90, 75, 55],
    header: ["Subject", "Total Marks", "Obtained Marks", "%", "Grade"],
    rows: data.subjects.map((s) => [
      s.subjectName,
      s.totalMarks,
      s.obtainedMarks,
      s.totalMarks > 0 ? ((s.obtainedMarks / s.totalMarks) * 100).toFixed(1) : "0.0",
      s.grade ?? "-",
    ]),
    fontSize: 9,
    rowHeight: 20,
    align: ["left", "center", "center", "center", "center"],
  });

  y = drawTable(page, fonts, {
    x: MARGIN,
    y: y - 2,
    widths: [215, 80, 90, 75, 55],
    header: ["Grand Total", String(data.totalMarks), String(data.obtainedMarks), `${data.percentage.toFixed(2)}%`, data.grade],
    rows: [],
    fontSize: 9,
    rowHeight: 22,
    align: ["left", "center", "center", "center", "center"],
  });

  y -= 26;
  const boxW = (CONTENT_W - 24) / 4;
  const summary: { label: string; value: string; color: RGB }[] = [
    { label: "Total Marks", value: String(data.totalMarks), color: NAVY },
    { label: "Obtained Marks", value: String(data.obtainedMarks), color: NAVY },
    { label: "Percentage", value: `${data.percentage.toFixed(2)}%`, color: NAVY },
    { label: "Result", value: data.status.toUpperCase(), color: statusColor(data.status) },
  ];
  summary.forEach((item, i) => {
    const bx = MARGIN + i * (boxW + 8);
    page.drawRectangle({ x: bx, y: y - 40, width: boxW, height: 40, color: LIGHT, borderColor: BORDER, borderWidth: 0.8 });
    page.drawRectangle({ x: bx, y: y - 3, width: boxW, height: 3, color: GOLD });
    page.drawText(item.label, { x: bx + 8, y: y - 16, size: 7.5, font: fonts.regular, color: GREY });
    page.drawText(fit(item.value, fonts.bold, 12, boxW - 16), {
      x: bx + 8,
      y: y - 32,
      size: 12,
      font: fonts.bold,
      color: item.color,
    });
  });
  y -= 62;

  page.drawText("Grading Scale", { x: MARGIN, y, size: 8.5, font: fonts.bold, color: NAVY });
  y -= 12;
  const scale = data.grading
    .slice()
    .sort((a, b) => b.minPercentage - a.minPercentage)
    .map((g) => `${g.grade}: ${g.minPercentage}% - ${g.maxPercentage}%`)
    .join("    |    ");
  page.drawText(fit(scale, fonts.regular, 8, CONTENT_W), { x: MARGIN, y, size: 8, font: fonts.regular, color: DARK });
  y -= 26;
  page.drawText(fit(`Remarks: ${data.remarks || "________________________"}`, fonts.italic, 8.5, CONTENT_W), {
    x: MARGIN,
    y,
    size: 8.5,
    font: fonts.italic,
    color: DARK,
  });

  page.drawLine({
    start: { x: MARGIN, y: 92 },
    end: { x: MARGIN + 150, y: 92 },
    thickness: 0.8,
    color: GREY,
  });
  page.drawLine({
    start: { x: PAGE_W - MARGIN - 150, y: 92 },
    end: { x: PAGE_W - MARGIN, y: 92 },
    thickness: 0.8,
    color: GREY,
  });
  page.drawText("Class Teacher", { x: MARGIN, y: 80, size: 8, font: fonts.regular, color: GREY });
  page.drawText("Principal", { x: PAGE_W - MARGIN - 150, y: 80, size: 8, font: fonts.regular, color: GREY });

  drawFooter(page, fonts, school, "This result card is issued by the school administration and is invalid without an official stamp.");
  return doc.save();
}

/* ------------------------------------------------------------------ */
/* ADMISSION FORM                                                      */
/* ------------------------------------------------------------------ */

export type AdmissionPdfData = {
  reference: string;
  status: string;
  createdAt: string | Date;
  sessionName: string | null;
  studentName: string;
  fatherName: string;
  dateOfBirth: string | null;
  gender: string;
  bForm: string | null;
  previousClass: string | null;
  classApplied: string;
  previousSchool: string | null;
  guardianName: string | null;
  relationship: string | null;
  contactNumber: string | null;
  alternateContact: string | null;
  address: string | null;
  remarks: string | null;
  documents: { docType: string; fileName: string }[];
};

export async function buildAdmissionPdf(data: AdmissionPdfData, school: SchoolSettings): Promise<Uint8Array> {
  const { doc, fonts } = await createDoc(`Admission Application ${data.reference}`);
  const logo = await loadLogoImage(doc, school.logoUrl);
  const page = doc.addPage([PAGE_W, PAGE_H]);
  let y = drawHeader(page, fonts, logo, school, {
    title: "ADMISSION APPLICATION FORM",
    subtitle: `Reference: ${data.reference}   |   Status: ${data.status}   |   Submitted: ${formatDate(
      data.createdAt as string,
    )}`,
    right: [`Reference: ${data.reference}`, `Status: ${data.status}`],
  });

  page.drawText("STUDENT INFORMATION", { x: MARGIN, y, size: 9, font: fonts.bold, color: NAVY });
  y -= 16;
  y = drawInfoGrid(
    page,
    fonts,
    MARGIN,
    y,
    CONTENT_W,
    [
      { label: "Student Name", value: data.studentName },
      { label: "Father Name", value: data.fatherName },
      { label: "Date of Birth", value: formatDate(data.dateOfBirth) },
      { label: "Gender", value: data.gender },
      { label: "B-Form / CNIC", value: data.bForm ?? "-" },
      { label: "Class Applied For", value: data.classApplied },
      { label: "Previous Class", value: data.previousClass ?? "-" },
      { label: "Previous School", value: data.previousSchool ?? "-" },
      { label: "Academic Session", value: data.sessionName ?? "-" },
      { label: "Application Date", value: formatDate(data.createdAt as string) },
    ],
    2,
    18,
    9,
  );

  y -= 14;
  page.drawText("GUARDIAN INFORMATION", { x: MARGIN, y, size: 9, font: fonts.bold, color: NAVY });
  y -= 16;
  y = drawInfoGrid(
    page,
    fonts,
    MARGIN,
    y,
    CONTENT_W,
    [
      { label: "Guardian Name", value: data.guardianName ?? "-" },
      { label: "Relationship", value: data.relationship ?? "-" },
      { label: "Contact Number", value: data.contactNumber ?? "-" },
      { label: "Alternate Contact", value: data.alternateContact ?? "-" },
      { label: "Residential Address", value: data.address ?? "-" },
      { label: "Remarks", value: data.remarks ?? "-" },
    ],
    2,
    18,
    9,
  );

  y -= 14;
  page.drawText("DOCUMENTS SUBMITTED", { x: MARGIN, y, size: 9, font: fonts.bold, color: NAVY });
  y -= 4;
  y = drawTable(page, fonts, {
    x: MARGIN,
    y,
    widths: [180, 335],
    header: ["Document", "File Reference"],
    rows: data.documents.map((d) => [d.docType, d.fileName]),
    fontSize: 8.5,
    rowHeight: 18,
    emptyText: "No documents attached",
  });

  y -= 26;
  page.drawText(
    "DECLARATION: I hereby declare that the information provided above is true and correct to the best of my knowledge.",
    { x: MARGIN, y, size: 8, font: fonts.regular, color: DARK },
  );
  y -= 44;
  page.drawLine({ start: { x: MARGIN, y }, end: { x: MARGIN + 150, y }, thickness: 0.8, color: GREY });
  page.drawLine({ start: { x: PAGE_W - MARGIN - 150, y }, end: { x: PAGE_W - MARGIN, y }, thickness: 0.8, color: GREY });
  page.drawText("Guardian Signature", { x: MARGIN, y: y - 12, size: 8, font: fonts.regular, color: GREY });
  page.drawText("Principal / Authorised Officer", { x: PAGE_W - MARGIN - 150, y: y - 12, size: 8, font: fonts.regular, color: GREY });

  drawFooter(page, fonts, school, "Office use only - admission reference is generated by the school management system.");
  return doc.save();
}

/* ------------------------------------------------------------------ */
/* TIMETABLE                                                           */
/* ------------------------------------------------------------------ */

export type TimetablePdfData = {
  className: string;
  sessionName: string | null;
  days: string[];
  rows: { label: string; time: string; isBreak: boolean; cells: Record<string, string> }[];
  warnings: string[];
};

export async function buildTimetablePdf(data: TimetablePdfData, school: SchoolSettings): Promise<Uint8Array> {
  const { doc, fonts } = await createDoc(`Timetable - ${data.className}`);
  const logo = await loadLogoImage(doc, school.logoUrl);
  const page = doc.addPage([PAGE_W, PAGE_H]);
  let y = drawHeader(page, fonts, logo, school, {
    title: `CLASS TIMETABLE - ${data.className.toUpperCase()}`,
    subtitle: `Academic Session: ${data.sessionName ?? "-"}   |   Working Days: ${data.days.length}   |   Printed: ${formatDate(new Date())}`,
    right: [`Class: ${data.className}`, `Session: ${data.sessionName ?? "-"}`],
  });

  const labelW = 96;
  const dayW = (CONTENT_W - labelW) / data.days.length;
  const widths = [labelW, ...data.days.map(() => dayW)];
  const header = ["Period", ...data.days];
  const rows = data.rows.map((row) => [
    row.isBreak ? row.label : `${row.label} (${row.time})`,
    ...data.days.map((day) => (row.isBreak ? row.label : row.cells[day] || "-")),
  ]);

  y = drawTable(page, fonts, {
    x: MARGIN,
    y,
    widths,
    header,
    rows,
    fontSize: 7.8,
    rowHeight: 26,
    align: ["left", ...data.days.map(() => "center" as Align)],
  });

  y -= 22;
  page.drawText("Legend: \"-\" indicates a free / unassigned period. Break rows are never assigned a subject.", {
    x: MARGIN,
    y,
    size: 8,
    font: fonts.regular,
    color: GREY,
  });
  if (data.warnings.length) {
    y -= 18;
    page.drawText("Generation Notes", { x: MARGIN, y, size: 9, font: fonts.bold, color: ORANGE });
    for (const warning of data.warnings.slice(0, 8)) {
      y -= 12;
      page.drawText(fit(`- ${warning}`, fonts.regular, 7.6, CONTENT_W), {
        x: MARGIN,
        y,
        size: 7.6,
        font: fonts.regular,
        color: DARK,
      });
    }
  }

  page.drawLine({ start: { x: PAGE_W - MARGIN - 150, y: 92 }, end: { x: PAGE_W - MARGIN, y: 92 }, thickness: 0.8, color: GREY });
  page.drawText("Principal", { x: PAGE_W - MARGIN - 150, y: 80, size: 8, font: fonts.regular, color: GREY });

  drawFooter(page, fonts, school, "Timetable generated by the SGST automatic timetable engine. Manual adjustments are permitted for authorised roles.");
  return doc.save();
}

/* ------------------------------------------------------------------ */
/* GENERIC REPORT                                                      */
/* ------------------------------------------------------------------ */

export type ReportPdfData = {
  title: string;
  subtitle?: string;
  columns: string[];
  widths?: number[];
  rows: (string | number)[][];
  summary?: string[];
  generatedBy?: string;
};

export async function buildReportPdf(data: ReportPdfData, school: SchoolSettings): Promise<Uint8Array> {
  const { doc, fonts } = await createDoc(data.title);
  const logo = await loadLogoImage(doc, school.logoUrl);
  const columns = data.columns;
  const widths =
    data.widths && data.widths.length === columns.length
      ? data.widths
      : columns.map(() => CONTENT_W / columns.length);
  const scale = CONTENT_W / widths.reduce((a, b) => a + b, 0);
  const scaledWidths = widths.map((w) => w * scale);
  const rowHeight = 18;
  const rowsPerPage = 26;

  const chunks: (string | number)[][][] = [];
  for (let i = 0; i < data.rows.length; i += rowsPerPage) chunks.push(data.rows.slice(i, i + rowsPerPage));
  if (!chunks.length) chunks.push([]);

  chunks.forEach((chunk, index) => {
    const page = doc.addPage([PAGE_W, PAGE_H]);
    let y = drawHeader(page, fonts, logo, school, {
      title: data.title.toUpperCase(),
      subtitle: data.subtitle ?? `Generated: ${formatDate(new Date())}`,
      right: [`Generated: ${formatDate(new Date())}`, `Records: ${data.rows.length}`],
    });
    y = drawTable(page, fonts, {
      x: MARGIN,
      y,
      widths: scaledWidths,
      header: columns,
      rows: chunk,
      fontSize: 8,
      rowHeight,
      emptyText: "No records found for the selected filters",
    });
    if (index === chunks.length - 1 && data.summary?.length) {
      y -= 18;
      for (const line of data.summary) {
        page.drawText(fit(line, fonts.bold, 9, CONTENT_W), { x: MARGIN, y, size: 9, font: fonts.bold, color: NAVY });
        y -= 14;
      }
    }
    if (data.generatedBy) {
      page.drawText(fit(`Generated by: ${data.generatedBy}`, fonts.regular, 7.5, CONTENT_W), {
        x: MARGIN,
        y: 52,
        size: 7.5,
        font: fonts.regular,
        color: GREY,
      });
    }
    drawFooter(page, fonts, school, `${school.name} - official report`, `Page ${index + 1} of ${chunks.length}`);
  });

  return doc.save();
}

export function pdfResponse(bytes: Uint8Array, filename: string, inline = false) {
  return new Response(Buffer.from(bytes) as unknown as BodyInit, {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
