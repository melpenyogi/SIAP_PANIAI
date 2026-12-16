import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

export function formatRupiah(value: number | string | null | undefined): string {
  const num = Number(value || 0);
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(num);
}

export function exportToExcel(filename: string, sheetName: string, rows: Array<Record<string, unknown>>) {
  const worksheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName.slice(0, 31));
  XLSX.writeFile(workbook, `${filename}.xlsx`);
}

export function exportToCsv(filename: string, rows: Array<Record<string, unknown>>) {
  if (rows.length === 0) return;
  const headers = Object.keys(rows[0]);
  const lines = [
    headers.join(','),
    ...rows.map((r) =>
      headers
        .map((h) => `"${String(r[h] ?? '').replace(/"/g, '""')}"`)
        .join(','),
    ),
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${filename}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportTableToPdf(params: {
  filename: string;
  title: string;
  subtitle: string;
  columns: string[];
  rows: Array<Array<string | number>>;
}) {
  const doc = new jsPDF({ orientation: params.columns.length > 6 ? 'landscape' : 'portrait' });
  doc.setFillColor(15, 41, 74);
  doc.rect(0, 0, doc.internal.pageSize.getWidth(), 28, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(13);
  doc.text('PEMERINTAH KABUPATEN PANIAI — PROVINSI PAPUA TENGAH', 14, 11);
  doc.setFontSize(10);
  doc.text(params.title, 14, 18);
  doc.setFontSize(8);
  doc.text(params.subtitle, 14, 24);

  autoTable(doc, {
    startY: 34,
    head: [params.columns],
    body: params.rows,
    styles: { fontSize: 8, cellPadding: 2.5 },
    headStyles: { fillColor: [15, 41, 74], textColor: 255 },
    alternateRowStyles: { fillColor: [248, 250, 252] },
  });

  const pageHeight = doc.internal.pageSize.getHeight();
  doc.setTextColor(100, 116, 139);
  doc.setFontSize(8);
  doc.text(
    `Dicetak melalui SIAP-Paniai pada ${new Date().toLocaleString('id-ID')}`,
    14,
    pageHeight - 10,
  );
  doc.save(`${params.filename}.pdf`);
}

export function exportSlipGajiPdf(slip: {
  nomorSlip: string;
  periodeLabel: string;
  pegawaiNama: string;
  pegawaiNip: string;
  jabatanNama: string;
  pangkatGolongan: string;
  opdNama: string;
  checksum: string;
  detail: {
    hariHadir: number;
    hariTerlambat: number;
    skorKinerja: string;
    gajiPokok: string;
    totalTunjangan: string;
    tppDiterima: string;
    totalPenambah: string;
    totalPotongan: string;
    gajiBersih: string;
    rincianJson?: Array<{ nama: string; kategori: string; sifat: string; jumlah: number }> | null;
  };
}) {
  const doc = new jsPDF();
  doc.setFillColor(15, 41, 74);
  doc.rect(0, 0, 210, 32, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(13);
  doc.text('PEMERINTAH KABUPATEN PANIAI', 14, 12);
  doc.setFontSize(9.5);
  doc.text('SLIP PENGHASILAN APARATUR SIPIL NEGARA (SIAP-Paniai)', 14, 19);
  doc.setFontSize(8.5);
  doc.text(`No. Slip: ${slip.nomorSlip}  |  Periode: ${slip.periodeLabel}`, 14, 26);

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(9.5);
  const info = [
    ['Nama Pegawai', slip.pegawaiNama, 'OPD', slip.opdNama],
    ['NIP / NRP', slip.pegawaiNip, 'Jabatan', slip.jabatanNama],
    ['Pangkat / Gol.', slip.pangkatGolongan, 'Kehadiran / Kinerja', `${slip.detail.hariHadir} Hari · Skor ${slip.detail.skorKinerja}%`],
  ];
  autoTable(doc, {
    startY: 38,
    body: info,
    theme: 'plain',
    styles: { fontSize: 8.5, cellPadding: 2 },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 32 }, 2: { fontStyle: 'bold', cellWidth: 34 } },
  });

  const rincianRows = (slip.detail.rincianJson || []).map((item) => [
    item.nama,
    item.kategori,
    item.sifat,
    formatRupiah(item.jumlah),
  ]);

  autoTable(doc, {
    startY: 66,
    head: [['Komponen Penghasilan / Potongan', 'Kategori', 'Sifat', 'Jumlah']],
    body: [
      ...rincianRows,
      ['Total Penghasilan Bruto', '', 'Penambah', formatRupiah(slip.detail.totalPenambah)],
      ['Total Potongan', '', 'Pengurang', formatRupiah(slip.detail.totalPotongan)],
      ['PENGHASILAN BERSIH DITERIMA', '', 'NETTO', formatRupiah(slip.detail.gajiBersih)],
    ],
    styles: { fontSize: 8.5, cellPadding: 3 },
    headStyles: { fillColor: [15, 41, 74], textColor: 255 },
    columnStyles: { 3: { halign: 'right' } },
  });

  const finalY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 150;
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(`Verifikasi Integritas Dokumen: ${slip.checksum}`, 14, finalY + 12);
  doc.text('Dokumen diterbitkan secara elektronik dan sah melalui sistem SIAP-Paniai.', 14, finalY + 18);

  doc.save(`${slip.nomorSlip}.pdf`);
}
