$source = @"
using System;
using System.IO;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;

public class PerfectIconBuilder {
    public static void GenerateMaster(string outputPath) {
        int size = 512;
        using (Bitmap bmp = new Bitmap(size, size, PixelFormat.Format32bppArgb))
        using (Graphics g = Graphics.FromImage(bmp)) {
            g.SmoothingMode = SmoothingMode.HighQuality;
            g.InterpolationMode = InterpolationMode.HighQualityBicubic;
            g.PixelOffsetMode = PixelOffsetMode.HighQuality;
            g.Clear(Color.Transparent);

            // 1. Black Squircle geometry (448x448 centered in 512x512: margin=32px on all sides)
            float pad = 32f;
            float sqSize = 448f;
            float radius = 104f;
            RectangleF rect = new RectangleF(pad, pad, sqSize, sqSize);

            using (GraphicsPath squircle = GetRoundedPath(rect, radius)) {
                // Background gradient: Deep obsidian (#18181d) to pitch black (#040406)
                using (LinearGradientBrush bgBrush = new LinearGradientBrush(
                    new PointF(256f, pad),
                    new PointF(256f, pad + sqSize),
                    Color.FromArgb(255, 24, 24, 28),
                    Color.FromArgb(255, 6, 6, 8))) {
                    g.FillPath(bgBrush, squircle);
                }

                // Inner radial glow in upper-center for physical luxury depth
                using (GraphicsPath glowPath = new GraphicsPath()) {
                    glowPath.AddEllipse(new RectangleF(128f, 64f, 256f, 220f));
                    using (PathGradientBrush glowBrush = new PathGradientBrush(glowPath)) {
                        glowBrush.CenterColor = Color.FromArgb(45, 255, 255, 255);
                        glowBrush.SurroundColors = new Color[] { Color.FromArgb(0, 0, 0, 0) };
                        g.FillPath(glowBrush, squircle);
                    }
                }

                // Precision metallic rim border (1.5px subtle white rim)
                using (Pen rimPen = new Pen(Color.FromArgb(55, 255, 255, 255), 2.0f)) {
                    g.DrawPath(rimPen, squircle);
                }
            }

            // 2. Core Emblem: Centered at exactly (256, 256)
            using (SolidBrush whiteBrush = new SolidBrush(Color.FromArgb(255, 255, 255, 255)))
            using (SolidBrush silverBrush = new SolidBrush(Color.FromArgb(240, 222, 226, 232))) {

                // Primary "L" pillar & base bar
                using (GraphicsPath lPath = new GraphicsPath()) {
                    lPath.StartFigure();
                    // Left vertical spine: from x=155 to 219
                    // Top angled modern cut: (155, 186) to (219, 151)
                    lPath.AddLine(155f, 186f, 219f, 151f);
                    lPath.AddLine(219f, 151f, 219f, 316f); // inner corner down
                    lPath.AddLine(219f, 316f, 334f, 316f); // base top edge right
                    // Base right angled cut: (334, 316) to (314, 376)
                    lPath.AddLine(334f, 316f, 314f, 376f);
                    lPath.AddLine(314f, 376f, 155f, 376f); // bottom horizontal edge left
                    lPath.AddLine(155f, 376f, 155f, 186f); // left vertical edge
                    lPath.CloseFigure();
                    g.FillPath(whiteBrush, lPath);
                }

                // Secondary Interlocking Book-Leaf / Facet
                using (GraphicsPath leafPath = new GraphicsPath()) {
                    leafPath.StartFigure();
                    leafPath.AddLine(245f, 216f, 334f, 216f);
                    leafPath.AddLine(334f, 216f, 334f, 266f);
                    leafPath.AddLine(334f, 266f, 287f, 266f);
                    leafPath.AddLine(287f, 266f, 287f, 291f);
                    leafPath.AddLine(287f, 291f, 245f, 291f);
                    leafPath.AddLine(245f, 291f, 245f, 216f);
                    leafPath.CloseFigure();
                    g.FillPath(silverBrush, leafPath);
                }

                // 4-Point Wisdom Spark (✦) centered at (334, 159)
                using (GraphicsPath starPath = new GraphicsPath()) {
                    float cx = 334f;
                    float cy = 159f;
                    float rOut = 24f;
                    float rIn = 7.5f;

                    PointF[] pts = new PointF[] {
                        new PointF(cx, cy - rOut),
                        new PointF(cx + rIn, cy - rIn),
                        new PointF(cx + rOut, cy),
                        new PointF(cx + rIn, cy + rIn),
                        new PointF(cx, cy + rOut),
                        new PointF(cx - rIn, cy + rIn),
                        new PointF(cx - rOut, cy),
                        new PointF(cx - rIn, cy - rIn)
                    };
                    starPath.AddPolygon(pts);
                    g.FillPath(whiteBrush, starPath);
                }

                // Accent dot
                g.FillEllipse(whiteBrush, 287f, 155f, 7f, 7f);
            }

            bmp.Save(outputPath, ImageFormat.Png);
        }
    }

    private static GraphicsPath GetRoundedPath(RectangleF r, float rad) {
        GraphicsPath path = new GraphicsPath();
        float d = rad * 2f;
        path.AddArc(r.X, r.Y, d, d, 180f, 90f);
        path.AddArc(r.Right - d, r.Y, d, d, 270f, 90f);
        path.AddArc(r.Right - d, r.Bottom - d, d, d, 0f, 90f);
        path.AddArc(r.X, r.Bottom - d, d, d, 90f, 90f);
        path.CloseFigure();
        return path;
    }
}
"@

Add-Type -TypeDefinition $source -ReferencedAssemblies "System.Drawing.dll"
$masterPngPath = "D:\PROJECTS\LL\resources\icon.png"
[PerfectIconBuilder]::GenerateMaster($masterPngPath)
Write-Output "Successfully generated perfectly centered master icon at $masterPngPath"
