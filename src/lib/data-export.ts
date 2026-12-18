import { downloadCsv, downloadBlob } from './csv';

export type ExportFormat = 'csv' | 'pdf' | 'docx';

export type ExportDataset = {
  fileName: string;
  title: string;
  headers: string[];
  rows: unknown[][];
  workspaceName?: string;
  workspaceLogoData?: string | null;
};

function cellText(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return Number.isNaN(value.valueOf()) ? '' : value.toLocaleString();
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) return value.map(cellText).filter(Boolean).join(', ');
  return JSON.stringify(value);
}

function outputFileName(fileName: string, format: ExportFormat) {
  const base = fileName.replace(/\.[^./\\]+$/, '').replace(/[<>:"|?*\u0000-\u001f]/g, '-').trim() || 'workspace-export';
  return `${base}.${format}`;
}

async function logoAsPngDataUrl(source: string | null | undefined) {
  if (!source) return null;
  return new Promise<string>((resolve, reject) => {
    const image = new Image();
    if (!source.startsWith('data:')) image.crossOrigin = 'anonymous';
    image.onload = () => {
      try {
        const ratio = Math.min(1, 600 / image.naturalWidth, 240 / image.naturalHeight);
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio));
        canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio));
        const context = canvas.getContext('2d');
        if (!context) throw new Error('Could not prepare the workspace logo for export.');
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/png'));
      } catch {
        reject(new Error('Could not prepare the workspace logo for export.'));
      }
    };
    image.onerror = () => reject(new Error('Could not load the workspace logo for export.'));
    image.src = source;
  });
}

function imageBytes(dataUrl: string) {
  const base64 = dataUrl.split(',')[1];
  if (!base64) throw new Error('The workspace logo could not be encoded for export.');
  const decoded = atob(base64);
  return Uint8Array.from(decoded, (character) => character.charCodeAt(0));
}

export async function exportDataset(format: ExportFormat, dataset: ExportDataset) {
  const filename = outputFileName(dataset.fileName, format);
  const rows = dataset.rows.map((row) => row.map(cellText));
  if (format === 'csv') {
    downloadCsv(filename, dataset.headers, rows);
    return;
  }

  const logo = await logoAsPngDataUrl(dataset.workspaceLogoData);
  if (format === 'pdf') {
    const [{ jsPDF }, { default: autoTable }] = await Promise.all([
      import('jspdf'),
      import('jspdf-autotable'),
    ]);
    const pdf = new jsPDF({ orientation: dataset.headers.length > 6 ? 'landscape' : 'portrait', unit: 'pt', format: 'a4' });
    const pageWidth = pdf.internal.pageSize.getWidth();
    const left = logo ? 54 : 36;
    if (logo) pdf.addImage(logo, 'PNG', 36, 24, 42, 28);
    pdf.setFontSize(16);
    pdf.text(dataset.title, left, 36);
    pdf.setFontSize(9);
    pdf.text(dataset.workspaceName || 'Workspace', left, 51);
    pdf.text(`Exported ${new Date().toLocaleString()}`, pageWidth - 36, 51, { align: 'right' });
    autoTable(pdf, {
      head: [dataset.headers],
      body: rows,
      startY: 68,
      margin: { left: 36, right: 36 },
      styles: { fontSize: 8, cellPadding: 4, overflow: 'linebreak' },
      headStyles: { fillColor: [62, 78, 70], textColor: [255, 255, 255] },
      alternateRowStyles: { fillColor: [246, 248, 247] },
    });
    pdf.save(filename);
    return;
  }

  const {
    Document, ImageRun, Packer, Paragraph, Table, TableCell, TableRow, TextRun, WidthType,
  } = await import('docx');
  const columnWidth = Math.max(1, Math.floor(100 / dataset.headers.length));
  const headerRow = new TableRow({
    tableHeader: true,
    children: dataset.headers.map((header) => new TableCell({
      width: { size: columnWidth, type: WidthType.PERCENTAGE },
      shading: { fill: '3E4E46' },
      children: [new Paragraph({ children: [new TextRun({ text: header, bold: true, color: 'FFFFFF' })] })],
    })),
  });
  const dataRows = rows.map((row) => new TableRow({
    children: dataset.headers.map((_, index) => new TableCell({
      width: { size: columnWidth, type: WidthType.PERCENTAGE },
      children: [new Paragraph(row[index] ?? '')],
    })),
  }));
  const children = [
    ...(logo ? [new Paragraph({ children: [new ImageRun({ data: imageBytes(logo), type: 'png', transformation: { width: 120, height: 48 } })] })] : []),
    new Paragraph({ children: [new TextRun({ text: dataset.workspaceName || 'Workspace', bold: true, size: 22 })] }),
    new Paragraph({ children: [new TextRun({ text: dataset.title, bold: true, size: 30 })] }),
    new Paragraph(`Exported ${new Date().toLocaleString()}`),
    new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: [headerRow, ...dataRows] }),
  ];
  const word = new Document({ sections: [{ children }] });
  downloadBlob(filename, await Packer.toBlob(word));
}
