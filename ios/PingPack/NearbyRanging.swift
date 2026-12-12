import Foundation
import NearbyInteraction

/// Distanță și direcție precise (UWB) față de prietenii aflați la câțiva metri.
/// Fiecare prieten are sesiunea lui; tokenurile se schimbă prin mesh, în mesaje `ni`.
@Observable
@MainActor
final class NearbyRanging {
    struct Reading {
        let meters: Double
        /// Unghiul față de partea de sus a telefonului, în grade, pozitiv spre dreapta; nil dacă UWB dă doar distanța.
        let degrees: Double?
        let at: Date
    }

    private static let freshness: TimeInterval = 3

    static var isSupported: Bool {
        NISession.deviceCapabilities.supportsPreciseDistanceMeasurement
    }

    private(set) var readings: [String: Reading] = [:]
    /// Pornește camera ca ajutor pentru direcție pe telefoanele care altfel dau doar distanța (iPhone 14 și mai noi).
    var precise = false {
        didSet {
            guard precise != oldValue else { return }
            peerTokens.keys.forEach(start)
        }
    }

    private var sessions: [String: NISession] = [:]
    private var delegates: [String: SessionDelegate] = [:]
    private var peerTokens: [String: NIDiscoveryToken] = [:]

    func reading(for friend: String, at date: Date) -> Reading? {
        guard let reading = readings[friend], date.timeIntervalSince(reading.at) < Self.freshness else { return nil }
        return reading
    }

    /// Tokenul meu pentru `friend`, de trimis prin mesh.
    func token(for friend: String) -> String? {
        guard Self.isSupported, let token = session(for: friend).discoveryToken else { return nil }
        return try? NSKeyedArchiver.archivedData(withRootObject: token, requiringSecureCoding: true).base64EncodedString()
    }

    /// Tokenul primit de la `friend`; pornește măsurarea când e nou.
    func connect(_ friend: String, token encoded: String) {
        guard Self.isSupported,
              let data = Data(base64Encoded: encoded),
              let token = try? NSKeyedUnarchiver.unarchivedObject(ofClass: NIDiscoveryToken.self, from: data),
              token != peerTokens[friend] else { return }
        peerTokens[friend] = token
        start(friend)
    }

    private func session(for friend: String) -> NISession {
        if let session = sessions[friend] { return session }
        let session = NISession()
        let delegate = SessionDelegate(friend: friend, ranging: self)
        session.delegateQueue = .main
        session.delegate = delegate
        sessions[friend] = session
        delegates[friend] = delegate
        return session
    }

    private func start(_ friend: String) {
        guard let token = peerTokens[friend] else { return }
        let configuration = NINearbyPeerConfiguration(peerToken: token)
        let capabilities = NISession.deviceCapabilities
        if precise, !capabilities.supportsDirectionMeasurement, capabilities.supportsCameraAssistance {
            configuration.isCameraAssistanceEnabled = true
        }
        session(for: friend).run(configuration)
    }

    fileprivate func update(_ friend: String, meters: Float?, direction: SIMD3<Float>?, horizontalAngle: Float?) {
        guard let meters else { return }
        let degrees: Double? = if let direction {
            // telefon ținut drept (prietenul pe -z) sau culcat (prietenul pe +y)
            atan2(Double(direction.x), Double(direction.y - direction.z)) * 180 / .pi
        } else {
            horizontalAngle.map { Double($0) * 180 / .pi }
        }
        readings[friend] = Reading(meters: Double(meters), degrees: degrees, at: .now)
    }

    fileprivate func lost(_ friend: String) {
        readings[friend] = nil
    }

    fileprivate func restart(_ friend: String) {
        start(friend)
    }

    fileprivate func invalidate(_ friend: String) {
        // sesiune nouă = token nou, trimis prietenului la următorul ciclu
        sessions[friend] = nil
        delegates[friend] = nil
        peerTokens[friend] = nil
        readings[friend] = nil
    }
}

private final class SessionDelegate: NSObject, NISessionDelegate {
    private let friend: String
    private weak var ranging: NearbyRanging?

    init(friend: String, ranging: NearbyRanging) {
        self.friend = friend
        self.ranging = ranging
    }

    func session(_ session: NISession, didUpdate nearbyObjects: [NINearbyObject]) {
        guard let object = nearbyObjects.first else { return }
        let (meters, direction, angle) = (object.distance, object.direction, object.horizontalAngle)
        let (friend, ranging) = (friend, ranging)
        MainActor.assumeIsolated {
            ranging?.update(friend, meters: meters, direction: direction, horizontalAngle: angle)
        }
    }

    func session(_ session: NISession, didRemove nearbyObjects: [NINearbyObject], reason: NINearbyObject.RemovalReason) {
        let timedOut = reason == .timeout
        let (friend, ranging) = (friend, ranging)
        MainActor.assumeIsolated {
            ranging?.lost(friend)
            if timedOut { ranging?.restart(friend) }
        }
    }

    func sessionSuspensionEnded(_ session: NISession) {
        let (friend, ranging) = (friend, ranging)
        MainActor.assumeIsolated { ranging?.restart(friend) }
    }

    func session(_ session: NISession, didInvalidateWith error: any Error) {
        let (friend, ranging) = (friend, ranging)
        MainActor.assumeIsolated { ranging?.invalidate(friend) }
    }
}
