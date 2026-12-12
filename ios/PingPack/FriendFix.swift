import Foundation
import PingPackKit

/// Unde e prietenul, din cea mai bună sursă: UWB când e aproape, altfel GPS + busolă.
struct FriendFix {
    enum Source { case uwb, gps }

    let meters: Double
    /// Rotația săgeții față de partea de sus a telefonului; nil când nu știm direcția.
    let rotation: Double?
    let source: Source

    init(friend: Message, me: Coordinate, heading: Double?, uwb: NearbyRanging.Reading?) {
        let gpsRotation = heading.map { me.bearing(to: friend.coordinate) - $0 }
        if let uwb {
            meters = uwb.meters
            // UWB dă uneori doar distanța: până apare direcția precisă, săgeata rămâne pe GPS
            rotation = uwb.degrees ?? gpsRotation
            source = .uwb
        } else {
            meters = me.distance(to: friend.coordinate)
            rotation = gpsRotation
            source = .gps
        }
    }

    var text: String {
        source == .uwb && meters < 10 ? "\(meters.formatted(.number.precision(.fractionLength(1)))) m" : distanceText(meters)
    }
}
