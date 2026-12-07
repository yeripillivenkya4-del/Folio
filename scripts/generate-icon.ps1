Add-Type -AssemblyName System.Drawing

$size = 1024
$bmp = New-Object System.Drawing.Bitmap($size, $size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
$g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::ClearTypeGridFit

# Clear to full transparent
$g.Clear([System.Drawing.Color]::Transparent)

# 1. Squircle geometry (920x920 centered in 1024x1024, leaving 52px outer padding for clean desktop drop shadow & framing)
$pad = 56
$sqSize = $size - ($pad * 2) # 912
$rect = New-Object System.Drawing.RectangleF($pad, $pad, $sqSize, $sqSize)
$radius = 210

function Get-RoundedRectPath([System.Drawing.RectangleF]$r, [float]$rad) {
    $p = New-Object System.Drawing.Drawing2D.GraphicsPath
    $d = $rad * 2
    $p.AddArc($r.X, $r.Y, $d, $d, 180, 90)
    $p.AddArc($r.Right - $d, $r.Y, $d, $d, 270, 90)
    $p.AddArc($r.Right - $d, $r.Bottom - $d, $d, $d, 0, 90)
    $p.AddArc($r.X, $r.Bottom - $d, $d, $d, 90, 90)
    $p.CloseFigure()
    return $p
}

$squirclePath = Get-RoundedRectPath $rect $radius

# 2. Drop shadow under the squircle for luxury depth
$shadowColor = [System.Drawing.Color]::FromArgb(60, 0, 0, 0)
$shadowBrush = New-Object System.Drawing.SolidBrush($shadowColor)
$shadowRect = New-Object System.Drawing.RectangleF($pad, $pad + 16, $sqSize, $sqSize)
$shadowPath = Get-RoundedRectPath $shadowRect $radius
$g.FillPath($shadowBrush, $shadowPath)
$shadowPath.Dispose()
$shadowBrush.Dispose()

# 3. Squircle Base Fill: Pitch Black with deep subtle radial/linear sheen (#070709 to #0d0d12)
$bgBrush = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
    (New-Object System.Drawing.PointF($size / 2, $pad)),
    (New-Object System.Drawing.PointF($size / 2, $pad + $sqSize)),
    [System.Drawing.Color]::FromArgb(255, 18, 18, 22),
    [System.Drawing.Color]::FromArgb(255, 5, 5, 7)
)
$g.FillPath($bgBrush, $squirclePath)
$bgBrush.Dispose()

# 4. Subtle inner border / rim highlight (1.5px fine white rim at 20% opacity to 6% opacity)
$rimPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(48, 255, 255, 255), 3.0)
$g.DrawPath($rimPen, $squirclePath)
$rimPen.Dispose()

# 5. Core LexiLearn Architectural "LL" Monogram & Lexicon Wings in Crisp White
# Center region is (pad + sqSize/2) = 512, 512.
# Let's draw an iconic, ultra-crisp geometric emblem:
#
# Primary "L" pillar:
# Vertical stem: x=340 to 450, y=280 to 740
# Base bar: x=340 to 680, y=630 to 740 with sleek 45-degree angled chamfer cut
# Interlocking upper accent / second L & book facet:
# Upper diagonal chevron / folded page: x=490 to 680, y=410 to 520
# Top right wisdom spark / diamond: center at (680, 290)

$whiteBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 255, 255, 255))
$silverBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(215, 240, 242, 245))
$accentGlow = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(120, 255, 255, 255))

# Draw the bold Architectural "L"
$lPath = New-Object System.Drawing.Drawing2D.GraphicsPath
$lPath.StartFigure()
# Top of vertical stem (angled modern cut)
$lPath.AddLine(330, 310, 435, 265) # Angled top
$lPath.AddLine(435, 265, 435, 625) # Inner corner down
$lPath.AddLine(435, 625, 690, 625) # Inner base bar right
$lPath.AddLine(690, 625, 690, 725) # Base bar right outer edge
$lPath.AddLine(690, 725, 330, 725) # Bottom base line left
$lPath.AddLine(330, 725, 330, 310) # Left outer vertical line
$lPath.CloseFigure()
$g.FillPath($whiteBrush, $lPath)
$lPath.Dispose()

# Draw Secondary Interlocking Page Wing / Upper Accent "L"
# Floating above the horizontal bar, giving the illusion of open book leaves & depth
$pagePath = New-Object System.Drawing.Drawing2D.GraphicsPath
$pagePath.StartFigure()
$pagePath.AddLine(485, 380, 690, 380) # Top of secondary leaf
$pagePath.AddLine(690, 380, 690, 470) # Right edge
$pagePath.AddLine(690, 470, 565, 470) # Inner corner
$pagePath.AddLine(565, 470, 565, 555) # Inner step down
$pagePath.AddLine(565, 555, 485, 555) # Step left
$pagePath.AddLine(485, 555, 485, 380) # Left edge
$pagePath.CloseFigure()
$g.FillPath($silverBrush, $pagePath)
$pagePath.Dispose()

# Draw Wisdom Spark / Lexicon Star (✦) in upper right
$sparkPath = New-Object System.Drawing.Drawing2D.GraphicsPath
$cx = 690
$cy = 280
$rOuter = 46
$rInner = 14
$sparkPoints = @(
    (New-Object System.Drawing.PointF($cx, $cy - $rOuter)),
    (New-Object System.Drawing.PointF($cx + $rInner, $cy - $rInner)),
    (New-Object System.Drawing.PointF($cx + $rOuter, $cy)),
    (New-Object System.Drawing.PointF($cx + $rInner, $cy + $rInner)),
    (New-Object System.Drawing.PointF($cx, $cy + $rOuter)),
    (New-Object System.Drawing.PointF($cx - $rInner, $cy + $rInner)),
    (New-Object System.Drawing.PointF($cx - $rOuter, $cy)),
    (New-Object System.Drawing.PointF($cx - $rInner, $cy - $rInner))
)
$sparkPath.AddPolygon($sparkPoints)
$g.FillPath($whiteBrush, $sparkPath)
$sparkPath.Dispose()

# Subtle brand wordmark dots at bottom
$dotBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(100, 255, 255, 255))
$g.FillEllipse($dotBrush, 470, 775, 12, 12)
$g.FillEllipse($dotBrush, 510, 775, 12, 12)
$g.FillEllipse($dotBrush, 550, 775, 12, 12)
$dotBrush.Dispose()

$squirclePath.Dispose()
$whiteBrush.Dispose()
$silverBrush.Dispose()
$accentGlow.Dispose()
$g.Dispose()

$outMasterPath = "D:\PROJECTS\LL\resources\master-icon.png"
$bmp.Save($outMasterPath, [System.Drawing.Imaging.ImageFormat]::Png)
$bmp.Dispose()
Write-Output "Successfully generated master-icon.png at $outMasterPath"
