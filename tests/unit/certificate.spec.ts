import { test, expect } from '@playwright/test';
import { jsPDF } from 'jspdf';
import { certificateDate, certificateFilename, certificateTitle, drawCertificate, fitSize } from '../../lib/certificate';

const draw = (studentName: string, courseTitle: string) => {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const written: string[] = [];
  const text = doc.text.bind(doc);
  doc.text = ((t: string, ...rest: unknown[]) => { written.push(String(t)); return (text as (...a: unknown[]) => jsPDF)(t, ...rest); }) as typeof doc.text;
  drawCertificate(doc, { studentName, courseTitle, issued: new Date(2026, 11, 17), id: 'SA-TEST1234' });
  return { doc, written };
};

test.describe('Completion certificate', () => {
  test('[CERT-UNIT-001] the batch number is left out of the course title', () => {
    expect(certificateTitle('Python Live Session (Batch 1)')).toBe('Python Live Session');
    expect(certificateTitle('Git for Beginners (batch 12) ')).toBe('Git for Beginners');
    expect(certificateTitle('Git for Beginners')).toBe('Git for Beginners');
  });

  test('[CERT-UNIT-002] the date and the file name', () => {
    expect(certificateDate(new Date(2026, 11, 17))).toBe('17 December 2026');
    expect(certificateFilename('  Asha   Rao ')).toBe('Asha_Rao_Certificate.pdf');
  });

  test('[CERT-UNIT-003] text shrinks until it fits and stops at the minimum', () => {
    const widthAt = (size: number) => size * 5;
    expect(fitSize(widthAt, 500, 46, 18)).toBe(46);
    expect(fitSize(widthAt, 150, 46, 18)).toBe(30);
    expect(fitSize(widthAt, 10, 46, 18)).toBe(18);
  });

  test('[CERT-UNIT-004] one page with the learner, the course, the date and the id', () => {
    const { doc, written } = draw('Asha Rao', 'Python for Beginners (Batch 2)');
    expect(doc.getNumberOfPages()).toBe(1);
    for (const t of ['Asha Rao', 'Python for Beginners', '17 December 2026', 'SA-TEST1234']) expect(written).toContain(t);
  });

  test('[CERT-UNIT-005] a Git certificate says nothing about Python', () => {
    expect(draw('Asha Rao', 'Git for Beginners').written.join(' ')).not.toMatch(/python/i);
  });
});
