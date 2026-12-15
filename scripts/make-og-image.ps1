# Regenerates public/brand/og-default.jpg (1200x630 link-preview image). Windows PowerShell.
# Usage: .\scripts\make-og-image.ps1 -LogoPath public\brand\zephyr-tai-logo.jpeg -Out public\brand\og-default.jpg
param([string]$LogoPath, [string]$Out)
Add-Type -AssemblyName System.Drawing
$W = 1200; $H = 630
$bmp = New-Object System.Drawing.Bitmap $W, $H
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.SmoothingMode = 'AntiAlias'; $g.InterpolationMode = 'HighQualityBicubic'; $g.TextRenderingHint = 'AntiAliasGridFit'

$navy = [System.Drawing.Color]::FromArgb(15, 35, 64)
$navyDark = [System.Drawing.Color]::FromArgb(10, 24, 45)
$gold = [System.Drawing.Color]::FromArgb(193, 154, 75)
$goldLight = [System.Drawing.Color]::FromArgb(226, 196, 124)
$g.Clear($navy)

# Subtle darker band on the right, and faint sprocket rings (brand motif from the hero)
$g.FillRectangle((New-Object System.Drawing.SolidBrush $navyDark), 840, 0, 360, $H)
$ringPen = New-Object System.Drawing.Pen ([System.Drawing.Color]::FromArgb(40, 226, 196, 124)), 3
foreach ($r in 150, 210, 270) { $g.DrawEllipse($ringPen, 1010 - $r, 300 - $r, 2 * $r, 2 * $r) }
$teethPen = New-Object System.Drawing.Pen ([System.Drawing.Color]::FromArgb(70, 193, 154, 75)), 10
$teethPen.DashPattern = @(1.2, 1.0)
$g.DrawEllipse($teethPen, 1010 - 180, 300 - 180, 360, 360)

# Logo on a white card (the logo has a white background; used unaltered)
$img = [System.Drawing.Image]::FromFile($LogoPath)
$cardX = 70; $cardY = 70; $cardW = 300; $cardH = 240
$g.FillRectangle([System.Drawing.Brushes]::White, $cardX, $cardY, $cardW, $cardH)
$scale = [Math]::Min(($cardW - 40) / $img.Width, ($cardH - 40) / $img.Height)
$lw = [int]($img.Width * $scale); $lh = [int]($img.Height * $scale)
$g.DrawImage($img, $cardX + ($cardW - $lw) / 2, $cardY + ($cardH - $lh) / 2, $lw, $lh)

# Text
$white = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::White)
$goldB = New-Object System.Drawing.SolidBrush $goldLight
$muted = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(190, 200, 216))
$fHead = New-Object System.Drawing.Font 'Segoe UI Semibold', 50, ([System.Drawing.FontStyle]::Regular), ([System.Drawing.GraphicsUnit]::Pixel)
$fSub = New-Object System.Drawing.Font 'Segoe UI', 28, ([System.Drawing.FontStyle]::Regular), ([System.Drawing.GraphicsUnit]::Pixel)
$fSmall = New-Object System.Drawing.Font 'Segoe UI Semibold', 22, ([System.Drawing.FontStyle]::Regular), ([System.Drawing.GraphicsUnit]::Pixel)
$g.DrawString('Motorcycle Spare Parts', $fHead, $white, 66, 350)
$g.DrawString('That Fit Your Bike.', $fHead, $goldB, 66, 410)
$g.FillRectangle((New-Object System.Drawing.SolidBrush $gold), 70, 492, 90, 4)
$dot = [string][char]0x00B7
$g.DrawString(('Nairobi CBD  {0}  Pay with M-Pesa  {0}  Collection or delivery' -f $dot), $fSub, $muted, 66, 510)
$g.DrawString(('PARTS FOR BAJAJ  {0}  TVS  {0}  HONDA  {0}  YAMAHA' -f $dot), $fSmall, $goldB, 70, 562)

# Save as JPEG (quality 86) â€” small enough for WhatsApp previews
$enc = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }
$p = New-Object System.Drawing.Imaging.EncoderParameters 1
$p.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter ([System.Drawing.Imaging.Encoder]::Quality), 86L
$bmp.Save($Out, $enc, $p)
$g.Dispose(); $bmp.Dispose(); $img.Dispose()
"{0} bytes" -f (Get-Item $Out).Length

