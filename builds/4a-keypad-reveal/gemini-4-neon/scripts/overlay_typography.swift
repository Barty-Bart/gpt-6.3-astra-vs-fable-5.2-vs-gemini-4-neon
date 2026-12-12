import Foundation
import CoreGraphics
import CoreText
import ImageIO
import UniformTypeIdentifiers

// K3 Dial — Studio Editorial Typography Compositor (macOS CoreGraphics + CoreText)
// Compiles cleanly with: swiftc -O scripts/overlay_typography.swift -o build/overlay_typography

let FPS: Double = 30.0
let WIDTH = 1920
let HEIGHT = 1080

func clamp01(_ x: Double) -> Double { max(0.0, min(1.0, x)) }
func easeOutQuart(_ t: Double) -> Double { let u = clamp01(t); return 1.0 - pow(1.0 - u, 4.0) }
func easeInCubic(_ t: Double) -> Double { let u = clamp01(t); return u * u * u }

func windowEnvelope(t: Double, tIn: Double, tOut: Double, fadeIn: Double = 0.45, fadeOut: Double = 0.30) -> (alpha: Double, slide: Double, ruleProgress: Double) {
    if t < tIn || t > tOut { return (0.0, 1.0, 0.0) }
    let inProg = clamp01((t - tIn) / fadeIn)
    let outProg = clamp01((tOut - t) / fadeOut)
    let alpha = easeOutQuart(inProg) * easeOutQuart(outProg)
    let slide = 1.0 - easeOutQuart(inProg) // 1 -> 0 smooth slide up out of mask
    let rule = easeOutQuart(clamp01((t - tIn) / (fadeIn * 1.15))) * easeOutQuart(outProg)
    return (alpha, slide, rule)
}

enum Align { case left, right, center }

func makeFont(name: String, size: CGFloat) -> CTFont {
    return CTFontCreateWithName(name as CFString, size, nil)
}

func drawTrackedText(
    ctx: CGContext,
    text: String,
    fontName: String,
    size: CGFloat,
    tracking: CGFloat,
    color: CGColor,
    x: CGFloat,
    yTop: CGFloat, // top-down coordinate (0 = top of 1080p frame)
    align: Align,
    slideOffsetPx: CGFloat,
    clipMaskHeight: CGFloat
) {
    let font = makeFont(name: fontName, size: size)
    let attrs: [NSAttributedString.Key: Any] = [
        NSAttributedString.Key(kCTFontAttributeName as String): font,
        NSAttributedString.Key(kCTForegroundColorAttributeName as String): color,
        NSAttributedString.Key(kCTKernAttributeName as String): tracking
    ]
    let attrStr = CFAttributedStringCreate(nil, text as CFString, attrs as CFDictionary)!
    let line = CTLineCreateWithAttributedString(attrStr)
    var ascent: CGFloat = 0
    var descent: CGFloat = 0
    var leading: CGFloat = 0
    let lineWidth = CGFloat(CTLineGetTypographicBounds(line, &ascent, &descent, &leading))

    // Convert top-down yTop to CoreGraphics bottom-up baseline Y
    let baselineY = CGFloat(HEIGHT) - yTop - ascent

    let drawX: CGFloat
    switch align {
    case .left: drawX = x
    case .right: drawX = x - lineWidth
    case .center: drawX = x - lineWidth * 0.5
    }

    ctx.saveGState()
    // Clip tightly around the line's resting bounding box so text rises cleanly out of an invisible Swiss mask!
    let clipRect = CGRect(
        x: drawX - 12,
        y: baselineY - descent - 6,
        width: lineWidth + 24,
        height: max(clipMaskHeight, ascent + descent + 14)
    )
    ctx.clip(to: clipRect)
    ctx.textMatrix = .identity
    ctx.textPosition = CGPoint(x: drawX, y: baselineY - slideOffsetPx)
    CTLineDraw(line, ctx)
    ctx.restoreGState()
}

func drawRule(ctx: CGContext, x: CGFloat, yTop: CGFloat, maxWidth: CGFloat, progress: Double, align: Align, alpha: Double) {
    let w = maxWidth * CGFloat(progress)
    if w <= 0.5 { return }
    let y = CGFloat(HEIGHT) - yTop
    let startX: CGFloat
    switch align {
    case .left: startX = x
    case .right: startX = x - w
    case .center: startX = x - w * 0.5
    }
    ctx.saveGState()
    ctx.setFillColor(CGColor(red: 0.87, green: 0.65, blue: 0.30, alpha: CGFloat(0.90 * alpha)))
    ctx.fill(CGRect(x: startX, y: y, width: w, height: 2.0))
    ctx.restoreGState()
}

func drawSubtleVignette(ctx: CGContext) {
    ctx.saveGState()
    let cs = CGColorSpaceCreateDeviceRGB()
    let colors = [
        CGColor(red: 0, green: 0, blue: 0, alpha: 0.0),
        CGColor(red: 0, green: 0, blue: 0, alpha: 0.0),
        CGColor(red: 0, green: 0, blue: 0, alpha: 0.32),
    ] as CFArray
    let locs: [CGFloat] = [0.0, 0.58, 1.0]
    if let grad = CGGradient(colorsSpace: cs, colors: colors, locations: locs) {
        let center = CGPoint(x: CGFloat(WIDTH) * 0.5, y: CGFloat(HEIGHT) * 0.5)
        ctx.drawRadialGradient(
            grad,
            startCenter: center,
            startRadius: 0,
            endCenter: center,
            endRadius: CGFloat(WIDTH) * 0.64,
            options: [.drawsAfterEndLocation]
        )
    }
    ctx.restoreGState()
}

func drawTopLeftScrim(ctx: CGContext, alpha: Double) {
    if alpha <= 0.002 { return }
    ctx.saveGState()
    let cs = CGColorSpaceCreateDeviceRGB()
    let colors = [
        CGColor(red: 0.008, green: 0.010, blue: 0.014, alpha: CGFloat(0.70 * alpha)),
        CGColor(red: 0.008, green: 0.010, blue: 0.014, alpha: CGFloat(0.32 * alpha)),
        CGColor(red: 0.008, green: 0.010, blue: 0.014, alpha: 0.0),
    ] as CFArray
    let locs: [CGFloat] = [0.0, 0.48, 1.0]
    if let grad = CGGradient(colorsSpace: cs, colors: colors, locations: locs) {
        let center = CGPoint(x: 240, y: CGFloat(HEIGHT) - 165)
        ctx.drawRadialGradient(
            grad,
            startCenter: center,
            startRadius: 0,
            endCenter: center,
            endRadius: 720,
            options: [.drawsBeforeStartLocation]
        )
    }
    ctx.restoreGState()
}

func drawTypographyBlock(
    ctx: CGContext,
    t: Double,
    tIn: Double,
    tOut: Double,
    x: CGFloat,
    yTop: CGFloat,
    align: Align,
    kicker: String,
    title: String,
    sub: String,
    titleSize: CGFloat = 52
) {
    let env = windowEnvelope(t: t, tIn: tIn, tOut: tOut, fadeIn: 0.48, fadeOut: 0.28)
    if env.alpha <= 0.002 { return }

    let envSub = windowEnvelope(t: t, tIn: tIn + 0.12, tOut: tOut, fadeIn: 0.48, fadeOut: 0.28)

    let brassCol = CGColor(red: 0.90, green: 0.68, blue: 0.34, alpha: CGFloat(0.98 * env.alpha))
    let whiteCol = CGColor(red: 0.97, green: 0.98, blue: 0.99, alpha: CGFloat(0.98 * env.alpha))
    let mutedCol = CGColor(red: 0.76, green: 0.79, blue: 0.84, alpha: CGFloat(0.94 * envSub.alpha))

    drawTrackedText(
        ctx: ctx, text: kicker, fontName: "SFMono-Medium", size: 15, tracking: 4.5,
        color: brassCol, x: x, yTop: yTop, align: align,
        slideOffsetPx: CGFloat(16.0 * env.slide), clipMaskHeight: 26
    )
    drawRule(ctx: ctx, x: x, yTop: yTop + 30, maxWidth: 44, progress: env.ruleProgress, align: align, alpha: env.alpha)
    drawTrackedText(
        ctx: ctx, text: title, fontName: "HelveticaNeue-Medium", size: titleSize, tracking: 3.5,
        color: whiteCol, x: x, yTop: yTop + 44, align: align,
        slideOffsetPx: CGFloat(34.0 * env.slide), clipMaskHeight: titleSize + 18
    )
    if envSub.alpha > 0.002 {
        drawTrackedText(
            ctx: ctx, text: sub, fontName: "HelveticaNeue-Light", size: 18, tracking: 3.2,
            color: mutedCol, x: x, yTop: yTop + 44 + titleSize + 14, align: align,
            slideOffsetPx: CGFloat(18.0 * envSub.slide), clipMaskHeight: 28
        )
    }
}

func renderOverlayOnFrame(inPath: String, outPath: String, frameIndex: Int) {
    let inURL = URL(fileURLWithPath: inPath)
    guard let src = CGImageSourceCreateWithURL(inURL as CFURL, nil),
          let img = CGImageSourceCreateImageAtIndex(src, 0, nil) else {
        fputs("Failed to read \(inPath)\n", stderr)
        return
    }

    let cs = CGColorSpaceCreateDeviceRGB()
    guard let ctx = CGContext(
        data: nil, width: WIDTH, height: HEIGHT, bitsPerComponent: 8, bytesPerRow: WIDTH * 4,
        space: cs, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
    ) else { return }

    ctx.interpolationQuality = .high
    ctx.setAllowsAntialiasing(true)
    ctx.setShouldAntialias(true)
    ctx.setAllowsFontSmoothing(true)
    ctx.setShouldSmoothFonts(true)

    // Draw base 3D Cycles frame
    ctx.draw(img, in: CGRect(x: 0, y: 0, width: WIDTH, height: HEIGHT))

    // Subtle cinema edge vignette
    drawSubtleVignette(ctx: ctx)

    let t = Double(frameIndex - 1) / FPS

    // Subtle dark fade-in from black (0.00s - 0.35s) & clean fade-to-black tail (14.60s - 15.00s)
    // Draw editorial shot-synced typography first:

    // SHOT 1: Silhouette Reveal (0.40s - 2.45s) — Upper Left
    drawTypographyBlock(
        ctx: ctx, t: t, tIn: 0.40, tOut: 2.45,
        x: 112, yTop: 108, align: .left,
        kicker: "PRECISION MACHINED",
        title: "K3 DIAL",
        sub: "CNC 6063 ANODIZED ALUMINUM",
        titleSize: 66
    )

    // SHOT 2: Tactile Keys (2.85s - 5.95s) — Upper Left (clean obsidian studio void!)
    drawTypographyBlock(
        ctx: ctx, t: t, tIn: 2.85, tOut: 5.95,
        x: 112, yTop: 100, align: .left,
        kicker: "01  /  TACTILE SWITCHES",
        title: "3× MECHANICAL KEYS",
        sub: "3.6 MM TRAVEL  ·  SCULPTED PBT",
        titleSize: 48
    )

    // SHOT 3: Knurled Brass Dial (6.45s - 9.35s) — Upper Left with seamless studio scrim for 100% legibility
    let s3Env = windowEnvelope(t: t, tIn: 6.35, tOut: 9.45, fadeIn: 0.40, fadeOut: 0.30)
    drawTopLeftScrim(ctx: ctx, alpha: s3Env.alpha)
    drawTypographyBlock(
        ctx: ctx, t: t, tIn: 6.45, tOut: 9.35,
        x: 112, yTop: 104, align: .left,
        kicker: "02  /  ROTARY ENCODER",
        title: "KNURLED BRASS",
        sub: "24 DETENTS  ·  AXIAL PUSH CLICK",
        titleSize: 50
    )

    // SHOT 4: Recessed USB-C (9.80s - 11.62s) — Upper Right
    drawTypographyBlock(
        ctx: ctx, t: t, tIn: 9.80, tOut: 11.62,
        x: 1808, yTop: 104, align: .right,
        kicker: "03  /  INTERFACE",
        title: "USB-C DIRECT",
        sub: "RECESSED PORT  ·  INSTANT WAKE",
        titleSize: 48
    )

    // SHOT 5: Hero Lockup (12.05s - 14.95s) — Centered Upper Editorial Lockup
    let heroEnv = windowEnvelope(t: t, tIn: 12.05, tOut: 15.05, fadeIn: 0.58, fadeOut: 0.10)
    if heroEnv.alpha > 0.002 {
        let heroSub = windowEnvelope(t: t, tIn: 12.25, tOut: 15.05, fadeIn: 0.55, fadeOut: 0.10)
        let titleCol = CGColor(red: 0.97, green: 0.98, blue: 0.99, alpha: CGFloat(0.98 * heroEnv.alpha))
        let subCol = CGColor(red: 0.76, green: 0.79, blue: 0.84, alpha: CGFloat(0.92 * heroSub.alpha))
        let footCol = CGColor(red: 0.78, green: 0.80, blue: 0.85, alpha: CGFloat(0.76 * heroSub.alpha))

        drawTrackedText(
            ctx: ctx, text: "K3 DIAL", fontName: "HelveticaNeue-Medium", size: 76, tracking: 16.0,
            color: titleCol, x: CGFloat(WIDTH) * 0.5, yTop: 84, align: .center,
            slideOffsetPx: CGFloat(38.0 * heroEnv.slide), clipMaskHeight: 96
        )
        drawRule(
            ctx: ctx, x: CGFloat(WIDTH) * 0.5, yTop: 184, maxWidth: 68,
            progress: heroEnv.ruleProgress, align: .center, alpha: heroEnv.alpha
        )
        if heroSub.alpha > 0.002 {
            drawTrackedText(
                ctx: ctx,
                text: "ANODIZED ALUMINUM   ·   3 TACTILE KEYS   ·   KNURLED BRASS   ·   USB-C",
                fontName: "SFMono-Regular", size: 15, tracking: 3.6,
                color: subCol, x: CGFloat(WIDTH) * 0.5, yTop: 204, align: .center,
                slideOffsetPx: CGFloat(16.0 * heroSub.slide), clipMaskHeight: 28
            )
            drawTrackedText(
                ctx: ctx,
                text: "MINIMALIST MACRO PAD  /  STUDIO EDITION",
                fontName: "SFMono-Regular", size: 12, tracking: 3.5,
                color: footCol, x: CGFloat(WIDTH) * 0.5, yTop: 1020, align: .center,
                slideOffsetPx: 0, clipMaskHeight: 22
            )
        }
    }

    // Subtle intro fade-in from pure black (0.00s - 0.30s) and smooth outro fade (14.65s - 15.00s)
    var fadeBlack: Double = 0.0
    if t < 0.28 {
        fadeBlack = 1.0 - easeOutQuart(t / 0.28)
    } else if t > 14.65 {
        fadeBlack = easeInCubic((t - 14.65) / 0.35)
    }
    if fadeBlack > 0.002 {
        ctx.setFillColor(CGColor(red: 0, green: 0, blue: 0, alpha: CGFloat(clamp01(fadeBlack))))
        ctx.fill(CGRect(x: 0, y: 0, width: WIDTH, height: HEIGHT))
    }

    guard let outImg = ctx.makeImage() else { return }
    let outURL = URL(fileURLWithPath: outPath)
    if let dst = CGImageDestinationCreateWithURL(outURL as CFURL, UTType.png.identifier as CFString, 1, nil) {
        CGImageDestinationAddImage(dst, outImg, nil)
        CGImageDestinationFinalize(dst)
    }
}

// CLI: overlay_typography <inDir> <outDir> [singleFrameNum]
let args = CommandLine.arguments
if args.count < 3 {
    fputs("Usage: overlay_typography <inDir> <outDir> [frameNum...]\n", stderr)
    exit(1)
}
let inDir = args[1]
let outDir = args[2]
try? FileManager.default.createDirectory(atPath: outDir, withIntermediateDirectories: true)

var frames: [Int] = []
if args.count > 3 {
    for a in args[3...] {
        if let n = Int(a) { frames.append(n) }
    }
} else {
    let files = (try? FileManager.default.contentsOfDirectory(atPath: inDir)) ?? []
    for f in files.sorted() {
        if f.hasPrefix("frame_") && f.hasSuffix(".png") {
            let numStr = String(f.dropFirst(6).dropLast(4))
            if let n = Int(numStr) { frames.append(n) }
        }
    }
}

let t0 = Date()
DispatchQueue.concurrentPerform(iterations: frames.count) { idx in
    let f = frames[idx]
    let fname = String(format: "frame_%04d.png", f)
    renderOverlayOnFrame(inPath: "\(inDir)/\(fname)", outPath: "\(outDir)/\(fname)", frameIndex: f)
}
let dt = Date().timeIntervalSince(t0)
print(String(format: "[Typography] Composited %d frames in %.2fs", frames.count, dt))
