import Foundation

public struct Message: Codable, Equatable, Sendable {
    public enum Kind: String, Codable, Sendable {
        case pos
        case sos
        /// Token Nearby Interaction (UWB) pentru prietenul din `to`.
        case ni
        case friend
        /// Harta comună a grupului, trimisă de gateway la 1 s.
        case map
    }

    public let messageID: UUID
    public let jumpTimes: Int
    public let kind: Kind
    public let origin: String
    public let path: [String]
    public let latitude: Double
    public let longitude: Double
    public let timestamp: Int
    /// Precizia GPS în metri; lipsește când poziția e simulată.
    public var accuracy: Double? = nil
    /// Destinatarul unui mesaj `ni`.
    public var to: String? = nil
    /// NIDiscoveryToken arhivat, în base64.
    public var token: String? = nil
    public var friends: [String]? = nil
    public var name: String? = nil
    public var points: [MapPoint]? = nil
    public var scale: Double? = nil
    /// Distanțele UWB măsurate de expeditor până la prieteni, în metri, la `pos`.
    public var ranges: [String: Double]? = nil

    private enum CodingKeys: String, CodingKey {
        case messageID = "msgId"
        case jumpTimes = "jump_times"
        case kind = "type"
        case origin = "id"
        case path
        case latitude = "lat"
        case longitude = "lon"
        case timestamp = "ts"
        case accuracy = "acc"
        case to
        case token
        case friends
        case name
        case points
        case scale
        case ranges
    }

    public var groupMap: GroupMap? {
        guard kind == .map, let points, let scale else { return nil }
        return GroupMap(points: points, scale: scale)
    }
}
