import Foundation

@Observable
@MainActor
public final class MeshNode {
    private static let initialJumpTimes = 5

    public private(set) var neighbors: Set<String> = []
    public private(set) var lastSeen: [String: Message] = [:]
    public private(set) var sosAlerts: [Message] = []
    /// Tokenuri UWB primite pentru acest telefon, după expeditor.
    public private(set) var peerTokens: [String: String] = [:]
    /// Ultima hartă comună primită de la gateway.
    public private(set) var groupMap: GroupMap?
    /// Ora locală la care a sosit harta, ca să nu depindem de ceasul Mac-ului.
    public private(set) var groupMapReceivedAt: Date?

    private let node: String
    private let transport: any Transport
    private var router: FloodRouter

    /// `bluetoothSending`: pe telefon pornește doar în fundal (`setBackground`), pe Mac e mereu pornit.
    public convenience init(node: String, bluetoothSending: Bool = false) {
        self.init(node: node, transport: CombinedTransport(
            multipeer: MultipeerTransport(node: node),
            bluetooth: BluetoothTransport(node: node, sending: bluetoothSending)
        ))
    }

    /// În fundal, Multipeer se oprește, deci mesajele pleacă pe Bluetooth.
    public func setBackground(_ background: Bool) async {
        await transport.setBluetoothSending(background)
    }

    init(node: String, transport: any Transport) {
        self.node = node
        self.transport = transport
        router = FloodRouter(node: node)
    }

    public func run(onDelivery: (Message) async -> Void = { _ in }) async {
        async let _ = transport.run()
        for await event in transport.events {
            switch event {
            case .neighborsChanged(let names):
                neighbors = names
            case .received(let message):
                guard case .delivered(let delivered, let relay) = router.receive(message) else { continue }
                if delivered.kind == .map {
                    groupMap = delivered.groupMap
                    groupMapReceivedAt = .now
                } else {
                    lastSeen[delivered.origin] = delivered
                }
                if delivered.kind == .sos {
                    sosAlerts.append(delivered)
                }
                if delivered.kind == .ni, delivered.to == node, let token = delivered.token {
                    peerTokens[delivered.origin] = token
                }
                if let relay {
                    await transport.send(relay)
                }
                await onDelivery(delivered)
            }
        }
    }

    public func send(_ kind: Message.Kind, latitude: Double, longitude: Double, accuracy: Double? = nil, to: String? = nil, token: String? = nil, friends: [String]? = nil, name: String? = nil, map: GroupMap? = nil, ranges: [String: Double]? = nil) async {
        let message = router.send(Message(
            messageID: UUID(),
            jumpTimes: Self.initialJumpTimes,
            kind: kind,
            origin: node,
            path: [],
            latitude: latitude,
            longitude: longitude,
            timestamp: Int(Date.now.timeIntervalSince1970),
            accuracy: accuracy,
            to: to,
            token: token,
            friends: friends,
            name: name,
            points: map?.points,
            scale: map?.scale,
            ranges: ranges
        ))
        await transport.send(message)
    }
}
