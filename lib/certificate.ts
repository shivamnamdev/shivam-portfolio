// The course completion certificate (SCP-168): an A4 landscape page drawn with jsPDF in the learner's browser.
// Only drawing lives here. Who may download it is decided elsewhere (lib/examRule.ts and the learning page).
import type { jsPDF } from 'jspdf';

export type CertificateData = { studentName: string; courseTitle: string; issued: Date; id: string };

type RGB = [number, number, number];
const INK: RGB = [28, 25, 23];
const PAPER: RGB = [253, 251, 246];
const NIGHT: RGB = [14, 13, 12];
const AMBER: RGB = [217, 119, 6];
const GOLD: RGB = [245, 158, 11];
const MUTED: RGB = [120, 113, 108];

/** Certificates never show the batch number, e.g. "Python Live Session (Batch 1)" -> "Python Live Session". */
export const certificateTitle = (title: string): string => title.replace(/\s*\(Batch\s*\d+\)/i, '').trim();

export const certificateDate = (d: Date): string => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

export const certificateFilename = (studentName: string): string => `${studentName.trim().replace(/\s+/g, '_')}_Certificate.pdf`;

/** The largest size, from `max` down to `min`, at which the text fits in `width`. `widthAt` measures the text at a given size. */
export function fitSize(widthAt: (size: number) => number, width: number, max: number, min: number): number {
  for (let size = max; size > min; size -= 1) if (widthAt(size) <= width) return size;
  return min;
}

export function drawCertificate(doc: jsPDF, data: CertificateData): void {
  const W = 297, H = 210, BAND = 74;
  const left = BAND + 20, right = W - 20, width = right - left;
  const fill = (c: RGB) => doc.setFillColor(...c);
  const stroke = (c: RGB, w: number) => { doc.setDrawColor(...c); doc.setLineWidth(w); };
  const type = (font: string, style: string, size: number, c: RGB) => { doc.setFont(font, style); doc.setFontSize(size); doc.setTextColor(...c); };
  const fit = (text: string, max: number, min: number) => fitSize((s) => { doc.setFontSize(s); return doc.getTextWidth(text); }, width, max, min);

  // Paper, the dark band on the left and its gold edge
  fill(PAPER); doc.rect(0, 0, W, H, 'F');
  fill(NIGHT); doc.rect(0, 0, BAND, H, 'F');
  fill(GOLD); doc.rect(BAND, 0, 1.6, H, 'F');
  stroke(AMBER, 0.35); doc.rect(BAND + 8, 9, W - BAND - 17, H - 18);

  // Band: faint rings, the wordmark and a seal
  stroke([48, 38, 20], 0.5);
  for (const r of [34, 46, 58, 70]) doc.circle(0, H, r, 'S');
  type('helvetica', 'bold', 19, [255, 255, 255]);
  doc.text('SHIVAM.', BAND / 2, 30, { align: 'center' });
  type('helvetica', 'normal', 8, GOLD);
  doc.text('LEARN BY DOING', BAND / 2, 38, { align: 'center', charSpace: 0 });

  const cx = BAND / 2, cy = 110;
  stroke(GOLD, 0.9); doc.circle(cx, cy, 25, 'S');
  stroke(GOLD, 0.3); doc.circle(cx, cy, 21.5, 'S');
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    doc.line(cx + Math.cos(a) * 26.5, cy + Math.sin(a) * 26.5, cx + Math.cos(a) * 29, cy + Math.sin(a) * 29);
  }
  stroke(GOLD, 2.2);
  doc.line(cx - 9, cy - 3, cx - 2.5, cy + 4);
  doc.line(cx - 2.5, cy + 4, cx + 10, cy - 10);
  type('helvetica', 'bold', 7.5, GOLD);
  doc.text('COMPLETED', cx, cy + 14, { align: 'center' });

  // Right side: what, who, which course
  type('helvetica', 'bold', 10, AMBER);
  doc.text('CERTIFICATE OF COMPLETION', left, 36);
  stroke(AMBER, 0.8); doc.line(left, 41, left + 18, 41);

  type('helvetica', 'normal', 12, MUTED);
  doc.text('This certifies that', left, 62);

  doc.setFont('times', 'bolditalic');
  const nameSize = fit(data.studentName, 46, 18);
  type('times', 'bolditalic', nameSize, INK);
  doc.text(data.studentName, left, 84, { maxWidth: width });
  stroke([214, 205, 190], 0.35); doc.line(left, 93, right, 93);

  type('helvetica', 'normal', 12, MUTED);
  doc.text('has successfully completed', left, 108);

  const title = certificateTitle(data.courseTitle);
  doc.setFont('helvetica', 'bold');
  const titleSize = fit(title, 25, 15);
  type('helvetica', 'bold', titleSize, INK);
  doc.text(title, left, 123, { maxWidth: width });

  type('helvetica', 'normal', 10.5, MUTED);
  doc.text('including the lessons, the hands-on practice and the requirements of the course.', left, 141, { maxWidth: width });

  // Bottom row: date and id on the left, signature on the right
  type('helvetica', 'normal', 7.5, MUTED);
  doc.text('DATE OF ISSUE', left, 172);
  doc.text('CERTIFICATE ID', left + 52, 172);
  type('helvetica', 'bold', 10.5, INK);
  doc.text(certificateDate(data.issued), left, 179);
  type('courier', 'bold', 10.5, INK);
  doc.text(data.id, left + 52, 179);

  const sx = right - 31;
  type('times', 'italic', 23, INK);
  doc.text('Shivam Namdev', sx, 169, { align: 'center' });
  stroke(INK, 0.3); doc.line(sx - 31, 173, sx + 31, 173);
  type('helvetica', 'normal', 8, MUTED);
  doc.text('Shivam Namdev, Instructor', sx, 179, { align: 'center' });
}
