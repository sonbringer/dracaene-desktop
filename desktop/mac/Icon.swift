import AppKit

/// Two swept locks with a common root. Coordinates run down from the top.
enum PetIcon {
    private static func path(_ x: CGFloat, _ y: CGFloat, _ segments: [[CGFloat]]) -> NSBezierPath {
        let p = NSBezierPath()
        p.move(to: NSPoint(x: x, y: y))
        for a in segments {
            p.curve(to: NSPoint(x: a[4], y: a[5]),
                    controlPoint1: NSPoint(x: a[0], y: a[1]),
                    controlPoint2: NSPoint(x: a[2], y: a[3]))
        }
        p.close()
        return p
    }

    private static func locks(small: Bool) -> (NSBezierPath, NSBezierPath) {
        let left = path(514, 782, [
            [485, 575, 374, 437, 211, 556],
            [197, 566, 185, 580, 174, 593],
            [151, 442, 253, 322, 379, 349],
            [492, 373, 524, 502, 514, 782]
        ])
        let right = path(514, 782, [
            [small ? 467 : 486, 593, small ? 525 : 485, 328, 643, 287],
            [762, 244, 875, 357, 853, 511],
            [732, 383, 601, 486, 551, 635],
            [534, 681, 524, 736, 514, 782]
        ])
        return (left, right)
    }

    // Template images inherit the menu bar's foreground, including selection.
    static let tray: NSImage = {
        let image = NSImage(size: NSSize(width: 20, height: 18), flipped: true) { _ in
            let c = NSGraphicsContext.current!.cgContext
            c.saveGState()
            defer { c.restoreGState() }
            c.translateBy(x: 10, y: 9.25)
            c.scaleBy(x: 0.027, y: 0.028)
            c.translateBy(x: -512, y: -518)
            let (left, right) = locks(small: true)
            NSColor.black.setFill()
            left.fill()
            right.fill()
            return true
        }
        image.isTemplate = true
        image.accessibilityDescription = "小挽昼"
        return image
    }()

    #if PET_ICON_TOOL
    private static func rgb(_ hex: Int, _ alpha: CGFloat = 1) -> NSColor {
        NSColor(srgbRed: CGFloat((hex >> 16) & 255)/255,
                green: CGFloat((hex >> 8) & 255)/255, blue: CGFloat(hex & 255)/255, alpha: alpha)
    }
    private static func draw(_ n: Int) {
        let c = NSGraphicsContext.current!.cgContext
        c.translateBy(x: 0, y: CGFloat(n))
        c.scaleBy(x: CGFloat(n)/1024, y: -CGFloat(n)/1024)
        func shade(_ p: NSBezierPath, _ colors: [Int], _ angle: CGFloat) {
            NSGradient(colors: colors.map { rgb($0) })!.draw(in: p, angle: angle)
        }

        let rect = NSRect(x: 92, y: 92, width: 840, height: 840)
        let tile = NSBezierPath(roundedRect: rect, xRadius: 194, yRadius: 194)
        c.saveGState()
        c.setShadow(offset: CGSize(width: 0, height: -12), blur: 20, color: rgb(0x11182d, 0.26).cgColor)
        rgb(0x263564).setFill()
        tile.fill()
        c.restoreGState()
        shade(tile, [0x607fbe, 0x374f8e, 0x19274d], 73)
        if n >= 64 {
            c.saveGState()
            tile.addClip()
            tile.lineWidth = 9
            rgb(0xc6dcff, 0.25).setStroke()
            tile.stroke()
            c.restoreGState()
        }

        let compact = n <= 32
        let (left, right) = locks(small: compact)
        c.saveGState()
        c.setShadow(offset: CGSize(width: 0, height: -16), blur: 22, color: rgb(0x091636, 0.44).cgColor)
        rgb(0xd0d7e6).setFill()
        let silhouette = NSBezierPath()
        silhouette.append(left)
        silhouette.append(right)
        silhouette.fill()
        c.restoreGState()

        // Cool undersides turn out under the pale front surface at each tip.
        shade(left, [0xd2dcf0,0x8593b5,0xb7c3df], 73)
        shade(right, [0xb1c1e2,0x8490b1,0xc2cfe5], 108)
        if compact {
            shade(left, [0xffffff,0xd6e4ff], 45)
            shade(right, [0xffffff,0xc2d6fb], 135)
            return
        }
        c.saveGState()
        left.addClip()
        let l = path(174,593,[
            [232,414,433,391,492,623],
            [505,653,513,747,514,782],
            [567,482,491,280,344,296],
            [198,298,127,440,174,593]
        ])
        shade(l,[0xffffff,0xf3f6ff,0xbcc8df,0x8a97b8],37)
        let lStreak = path(200,482,[
            [239,381,326,339,406,374],
            [329,352,262,410,224,490],
            [215,485,207,483,200,482]
        ])
        rgb(0xffffff,0.84).setFill()
        lStreak.fill()
        c.restoreGState()
        c.saveGState()
        right.addClip()
        let r = path(514,782,[
            [515,552,658,301,853,511],
            [897,312,705,172,584,278],
            [469,376,452,651,514,782]
        ])
        shade(r,[0xffffff,0xf4f8ff,0xc7d4eb,0x919ec1],141)
        let rStreak = path(544,461,[
            [568,332,660,249,767,332],
            [677,291,613,350,566,472],
            [559,466,551,462,544,461]
        ])
        rgb(0xffffff,0.85).setFill()
        rStreak.fill()
        c.restoreGState()
    }

    static func export(to folder: URL) throws {
        for size in [16,32,128,256,512] {
            for scale in [1,2] {
                let n = size * scale
                let rep = NSBitmapImageRep(bitmapDataPlanes:nil, pixelsWide:n, pixelsHigh:n, bitsPerSample:8,
                    samplesPerPixel:4, hasAlpha:true, isPlanar:false, colorSpaceName:.deviceRGB, bytesPerRow:0, bitsPerPixel:0)!
                NSGraphicsContext.saveGraphicsState()
                NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep:rep)
                draw(n)
                NSGraphicsContext.restoreGraphicsState()
                let name = "icon_\(size)x\(size)" + (scale == 2 ? "@2x" : "") + ".png"
                try rep.representation(using:.png, properties:[:])!.write(to:folder.appendingPathComponent(name))
            }
        }
    }
    #endif
}

#if PET_ICON_TOOL
@main
struct IconTool {
    static func main() throws {
        try PetIcon.export(to:URL(fileURLWithPath:CommandLine.arguments[1]))
    }
}
#endif
