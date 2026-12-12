import PingPackKit
import SwiftUI

/// Harta comună de la gateway: nordul sus, mijlocul grupului în centru, fiecare unde e de fapt.
struct GroupMapView: View {
    private static let cornerRadius = 44.0

    let map: GroupMap
    let myID: String
    let book: FriendBook
    let ranging: NearbyRanging
    let now: Date

    var body: some View {
        let me = map.point(of: myID)
        let friends = map.points.filter { book.ids.contains($0.id) }
        GeometryReader { proxy in
            let rim = CGRect(origin: .zero, size: proxy.size).insetBy(dx: 36, dy: 30)
            let area = rim.insetBy(dx: 40, dy: 50)
            ZStack {
                RoundedRectangle(cornerRadius: Self.cornerRadius)
                    .stroke(Color.ppNight600, lineWidth: 1.5)
                    .frame(width: rim.width, height: rim.height)
                    .position(x: rim.midX, y: rim.midY)
                Text("N")
                    .font(.caption2.weight(.semibold))
                    .foregroundStyle(Color.ppMist400)
                    .position(x: rim.midX, y: rim.minY - 14)
                if let me {
                    let spot = Self.spot(me, in: area)
                    YouMark()
                        .background {
                            GeometryReader { Color.clear.preference(key: YouMarkFrame.self, value: $0.frame(in: .global)) }
                        }
                        .position(spot)
                }
                ForEach(friends, id: \.id) { friend in
                    let spot = Self.spot(friend, in: area)
                    VStack(spacing: 2) {
                        if let text = distance(to: friend, from: me) {
                            distanceLabel(text, size: 15, relativeTo: .subheadline)
                                .foregroundStyle(Color.ppPaper)
                        }
                        Text(book.name(of: friend.id))
                            .font(.caption2.weight(.medium))
                            .foregroundStyle(Color.ppMist400)
                    }
                    .fixedSize()
                    .position(x: spot.x, y: spot.y + 46)
                    NavigationLink(value: friend.id) {
                        FriendAvatar(name: book.name(of: friend.id), color: book.color(of: friend.id), size: 48)
                    }
                    .position(spot)
                }
            }
            .animation(.easeOut(duration: Brand.Motion.base), value: map)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Harta gășcii, cu nordul în sus")
        .accessibilityValue(friends.map { friend in
            distance(to: friend, from: me).map { "\(book.name(of: friend.id)), \($0)" } ?? book.name(of: friend.id)
        }.joined(separator: "; "))
    }

    /// UWB când îl măsor eu direct (exact), altfel distanța de pe hartă, cu „~”.
    private func distance(to friend: MapPoint, from me: MapPoint?) -> String? {
        if let reading = ranging.reading(for: friend.id, at: now) {
            return reading.meters < 10 ? "\(reading.meters.formatted(.number.precision(.fractionLength(1)))) m" : distanceText(reading.meters)
        }
        return me.map { "~" + distanceText(map.meters(from: $0, to: friend)) }
    }

    /// `x` spre est, `y` spre nord (pe ecran, în sus); scara e aceeași pe ambele axe.
    static func spot(_ point: MapPoint, in area: CGRect) -> CGPoint {
        let half = min(area.width, area.height) / 2
        return CGPoint(x: area.midX + point.x * half, y: area.midY - point.y * half)
    }
}
