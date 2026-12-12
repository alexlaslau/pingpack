import PingPackKit
import SwiftUI

// PingPack brand tokens v1 (brandbook p30)
extension Color {
    init(hex: UInt32) {
        self.init(.sRGB,
                  red: Double((hex >> 16) & 0xFF) / 255,
                  green: Double((hex >> 8) & 0xFF) / 255,
                  blue: Double(hex & 0xFF) / 255)
    }

    static let ppNight950 = Color(hex: 0x0A0A12)
    static let ppNight900 = Color(hex: 0x12121C)
    static let ppNight800 = Color(hex: 0x1C1C2A)
    static let ppNight700 = Color(hex: 0x26263A)
    static let ppNight600 = Color(hex: 0x34344C)
    static let ppMist400 = Color(hex: 0x8A8AA3)
    static let ppMist300 = Color(hex: 0xB4B4C8)
    static let ppPaper = Color(hex: 0xF4F4F8)

    static let ppLime = Color(hex: 0xC8FF2E)   // tu, acțiunea principală
    static let ppCyan = Color(hex: 0x3DE0FF)   // prieteni, mesh
    static let ppSOS = Color(hex: 0xFF2D55)    // DOAR SOS
    static let ppAmber = Color(hex: 0xFFB020)  // aglomerație

    static let ppFriends: [Color] = [
        Color(hex: 0x3DE0FF), Color(hex: 0xA98BFF), Color(hex: 0xFF7AD9),
        Color(hex: 0xFF8A3D), Color(hex: 0xFFE14D), Color(hex: 0xF4F4F8),
    ]
}

enum Brand {
    enum Space {
        static let xs = 4.0, s = 8.0, m = 12.0, l = 16.0, xl = 24.0, xxl = 32.0, xxxl = 48.0, huge = 64.0
    }

    enum Radius {
        static let small = 10.0, card = 16.0, panel = 24.0
    }

    enum Motion {
        static let press = 0.1, fast = 0.16, base = 0.24
        static let sheet = Animation.spring(duration: 0.4, bounce: 0)
        static let land = Animation.spring(duration: 0.5, bounce: 0.3)
    }
}

extension Font {
    /// Unbounded, variabil: 500 / 700 / 800. Crește cu Dynamic Type după `style`.
    static func display(_ size: CGFloat, _ weight: Font.Weight = .bold, relativeTo style: Font.TextStyle = .title) -> Font {
        .custom("Unbounded", size: size, relativeTo: style).weight(weight)
    }

    /// JetBrains Mono pentru distanțe și trasee. Fontul variabil n-are instanța 600 și `.weight` nu-l mișcă,
    /// așa că alegem instanța după nume: Bold pentru cifre, Regular pentru rest.
    static func mono(_ size: CGFloat, bold: Bool = true, relativeTo style: Font.TextStyle = .body) -> Font {
        .custom(bold ? "JetBrainsMonoRoman-Bold" : "JetBrainsMonoRoman-Regular", size: size, relativeTo: style)
    }
}

extension FriendBook {
    /// Culoarea prietenului, în ordinea din brandbook (roșul nu e niciodată culoare de prieten).
    func color(of id: String) -> Color {
        Color.ppFriends[(ids.firstIndex(of: id) ?? 0) % Color.ppFriends.count]
    }
}

/// Unghi între -180 și 180 de grade.
func normalized(_ degrees: Double) -> Double {
    let d = degrees.truncatingRemainder(dividingBy: 360)
    return d > 180 ? d - 360 : d < -180 ? d + 360 : d
}

struct FriendAvatar: View {
    let name: String
    let color: Color
    var size = 40.0
    var stale = false

    var body: some View {
        Text(name.prefix(1).uppercased())
            .font(.system(size: size * 0.42, weight: .heavy))
            .foregroundStyle(stale ? color : .ppNight950)
            .frame(width: size, height: size)
            .background {
                if stale {
                    Circle().strokeBorder(color, lineWidth: 2)
                } else {
                    Circle().fill(color)
                }
            }
            .opacity(stale ? 0.6 : 1)
    }
}

/// Tu: punctul lime cu cele două unde din emblemă.
struct YouMark: View {
    var body: some View {
        ZStack {
            Circle().stroke(Color.ppMist400.opacity(0.7), lineWidth: 2.5).frame(width: 60, height: 60)
            Circle().stroke(Color.ppMist300, lineWidth: 2.5).frame(width: 36, height: 36)
            Circle().fill(Color.ppLime).frame(width: 16, height: 16)
        }
        .accessibilityHidden(true)
    }
}

struct PillButtonStyle: ButtonStyle {
    var fill = Color.ppLime
    var text = Color.ppNight950

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.headline.weight(.bold))
            .foregroundStyle(text)
            .frame(maxWidth: .infinity, minHeight: 56)
            .padding(.horizontal, Brand.Space.xl)
            .background(fill, in: .capsule)
            .scaleEffect(configuration.isPressed ? 0.97 : 1)
            .animation(.easeOut(duration: Brand.Motion.press), value: configuration.isPressed)
    }
}

extension ButtonStyle where Self == PillButtonStyle {
    static var quiet: PillButtonStyle { PillButtonStyle(fill: .ppNight800, text: .ppPaper) }
}
