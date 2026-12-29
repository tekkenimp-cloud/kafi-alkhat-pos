import { BrowserWindow } from 'electron';
import { execFile } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';

export interface WindowsPrinterDiagnostic {
  found: boolean;
  name: string;
  portName: string;
  driverName: string;
  status: string;
  jobCount: number;
  usbPorts: string[];
  warning: string;
}

function runCommandAsync(file: string, args: string[], timeoutMs = 15000): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(file, args, { timeout: timeoutMs, windowsHide: true }, (err, stdout, stderr) => {
      if (err) reject(new Error(stderr?.trim() || stdout?.trim() || err.message));
      else resolve(stdout || '');
    });
  });
}

export async function diagnoseWindowsPrinter(printerName: string): Promise<WindowsPrinterDiagnostic> {
  if (process.platform !== 'win32') {
    return {
      found: false,
      name: printerName,
      portName: '',
      driverName: '',
      status: 'غير متاح',
      jobCount: 0,
      usbPorts: [],
      warning: '',
    };
  }
  const safeName = printerName.replace(/'/g, "''");
  const psScript = `
    $ErrorActionPreference = 'SilentlyContinue'
    $target = '${safeName}'
    $printers = @(Get-Printer)
    $p = if ($target) { $printers | Where-Object { $_.Name -eq $target } | Select-Object -First 1 } else { $printers | Where-Object { $_.Default -eq $true } | Select-Object -First 1 }
    if (-not $p) { $p = $printers | Where-Object { $_.Default -eq $true } | Select-Object -First 1 }
    if (-not $p) { $p = $printers | Select-Object -First 1 }
    $jobs = if ($p) { @(Get-PrintJob -PrinterName $p.Name).Count } else { 0 }
    $usbPorts = @(Get-PrinterPort | Where-Object { $_.Name -like 'USB*' } | Select-Object -ExpandProperty Name)
    [PSCustomObject]@{
      found = [bool]($null -ne $p)
      name = if ($p) { [string]$p.Name } else { $target }
      portName = if ($p) { [string]$p.PortName } else { '' }
      driverName = if ($p) { [string]$p.DriverName } else { '' }
      status = if ($p) { [string]$p.PrinterStatus } else { 'NotFound' }
      jobCount = [int]$jobs
      usbPorts = $usbPorts
    } | ConvertTo-Json -Compress
  `;
  const raw = await runCommandAsync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', psScript], 9000);
  const data = JSON.parse(raw.trim() || '{}');
  const port = String(data.portName || '');
  const status = String(data.status || '');
  const jobs = Number(data.jobCount || 0);
  const usbPorts: string[] = Array.isArray(data.usbPorts)
    ? data.usbPorts
    : data.usbPorts
      ? [String(data.usbPorts)]
      : [];

  let warning = '';
  if (!data.found) {
    warning = 'الطابعة غير موجودة في إعدادات ويندوز — تأكد من تثبيت تعريفها.';
  } else if (/^LPT|^COM/i.test(port)) {
    warning = `⚠️ الطابعة مربوطة على منفذ قديم (${port}) وليس منفذ USB! اضغط «خصائص (المنفذ)» ← تبويب «المنافذ / Ports» واختر منفذ USB (${usbPorts.join(' أو ') || 'USB001'}).`;
  } else if (/offline|paused|error|paperout|jammed/i.test(status)) {
    warning = `⚠️ حالة الطابعة في ويندوز هي (${status}) — افتح «طابور الطباعة» وتأكد من إلغاء «إيقاف الطباعة مؤقتاً» و«استخدام الطابعة دون اتصال».`;
  } else if (jobs > 0) {
    warning = `⚠️ يوجد ${jobs} أمر طباعة معلّق في طابور الطابعة! اضغط «طابور الطباعة» لإلغاء المعلّق أو «خصائص (المنفذ)» للتحقق من منفذ USB.`;
  }

  return {
    found: Boolean(data.found),
    name: String(data.name || printerName),
    portName: port,
    driverName: String(data.driverName || ''),
    status,
    jobCount: jobs,
    usbPorts,
    warning,
  };
}

/**
 * Renders an HTML thermal receipt to a high-DPI crisp PNG via Electron offscreen capture,
 * then prints it natively via Windows .NET System.Drawing.Printing.PrintDocument (GDI).
 * Works reliably on ALL Xprinter XP-80 / XP-58 / Rongta / Epson / POS thermal printers
 * even when Chromium's silent webContents.print fails or hangs!
 */
export async function printHtmlViaWindowsGdi(
  html: string,
  printerName: string,
  is58mm: boolean
): Promise<void> {
  const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const tmpHtml = path.join(os.tmpdir(), `kafi-rcpt-${stamp}.html`);
  const tmpPng = path.join(os.tmpdir(), `kafi-rcpt-${stamp}.png`);
  const tmpPs1 = path.join(os.tmpdir(), `kafi-rcpt-${stamp}.ps1`);

  // CSS layout width matching real thermal printable width at 2x scale -> ~576px (80mm) or ~384px (58mm)
  const cssWidth = is58mm ? 196 : 288;
  const zoom = 2.0;
  const captureWidth = Math.round(cssWidth * zoom);

  fs.writeFileSync(tmpHtml, html, 'utf8');

  const win = new BrowserWindow({
    show: false,
    width: captureWidth,
    height: 1600,
    useContentSize: true,
    backgroundColor: '#ffffff',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      offscreen: true,
      backgroundThrottling: false,
    },
  });

  try {
    await win.loadFile(tmpHtml);
    win.webContents.setZoomFactor(zoom);
    await new Promise((r) => setTimeout(r, 180));

    const bodyCssHeight = Number(
      await win.webContents.executeJavaScript(
        `Math.ceil(Math.max(document.body.getBoundingClientRect().height, document.body.scrollHeight))`
      )
    );
    const captureHeight = Math.max(180, Math.min(4000, Math.ceil((bodyCssHeight + 14) * zoom)));
    win.setContentSize(captureWidth, captureHeight);
    await new Promise((r) => setTimeout(r, 140));

    const nativeImg = await win.webContents.capturePage({
      x: 0,
      y: 0,
      width: captureWidth,
      height: captureHeight,
    });
    fs.writeFileSync(tmpPng, nativeImg.toPNG());
  } finally {
    if (!win.isDestroyed()) {
      win.close();
    }
  }

  // Target width in hundredths of an inch (72mm = 283, 48mm = 189)
  const targetWidthHundredths = is58mm ? 189 : 283;
  const safePrinter = printerName.replace(/'/g, "''");
  const safePng = tmpPng.replace(/'/g, "''");

  const psContent = `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$img = [System.Drawing.Image]::FromFile('${safePng}')
try {
  $doc = New-Object System.Drawing.Printing.PrintDocument
  $targetName = '${safePrinter}'
  if ($targetName -ne '') {
    $doc.PrinterSettings.PrinterName = $targetName
  }
  if (-not $doc.PrinterSettings.IsValid) {
    throw "الطابعة غير متوفرة في ويندوز: $targetName"
  }
  $doc.DocumentName = 'Kafi Al-Khat Receipt'
  $doc.PrintController = New-Object System.Drawing.Printing.StandardPrintController
  $doc.DefaultPageSettings.Margins = New-Object System.Drawing.Printing.Margins(0, 0, 0, 0)

  $script:srcY = 0
  $maxW = ${targetWidthHundredths}

  $doc.add_PrintPage({
    param($sender, $e)
    $e.Graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $e.Graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
    $e.Graphics.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality

    $boundsW = [int][Math]::Floor($e.PageBounds.Width)
    $drawW = if ($boundsW -gt 80 -and $boundsW -lt $maxW) { $boundsW } else { $maxW }
    $scale = $drawW / [double]$img.Width

    $pageH = [int][Math]::Floor($e.PageBounds.Height)
    if ($pageH -lt 200) { $pageH = 1100 }
    $maxSliceSrcH = [int][Math]::Floor($pageH / $scale)
    if ($maxSliceSrcH -lt 100) { $maxSliceSrcH = $img.Height }

    $remainSrcH = $img.Height - $script:srcY
    $sliceSrcH = if ($remainSrcH -gt $maxSliceSrcH) { $maxSliceSrcH } else { $remainSrcH }
    $drawH = [int][Math]::Ceiling($sliceSrcH * $scale)

    $destRect = New-Object System.Drawing.Rectangle(0, 0, $drawW, $drawH)
    $srcRect = New-Object System.Drawing.Rectangle(0, $script:srcY, $img.Width, $sliceSrcH)
    $e.Graphics.DrawImage($img, $destRect, $srcRect, [System.Drawing.GraphicsUnit]::Pixel)

    $script:srcY += $sliceSrcH
    $e.HasMorePages = ($script:srcY -lt $img.Height)
  })

  $doc.Print()
  Write-Output 'GDI_OK'
} finally {
  $img.Dispose()
}
`;

  try {
    fs.writeFileSync(tmpPs1, '\uFEFF' + psContent, 'utf8');
    await runCommandAsync(
      'powershell.exe',
      ['-NoProfile', '-STA', '-ExecutionPolicy', 'Bypass', '-File', tmpPs1],
      18000
    );
  } finally {
    for (const f of [tmpHtml, tmpPng, tmpPs1]) {
      try {
        if (fs.existsSync(f)) fs.unlinkSync(f);
      } catch {
        // ignore
      }
    }
  }
}
