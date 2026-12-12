@preconcurrency import MultipeerConnectivity
import os

private let logger = Logger(subsystem: "PingPack", category: "transport")

actor MultipeerTransport: Transport {
    private static let serviceType = "pingpack"
    private static let invitationTimeout: TimeInterval = 10
    private static let connectingTimeout: Duration = .seconds(15)
    private static let reconnectDelay: Duration = .seconds(3)

    nonisolated let events: AsyncStream<TransportEvent>
    private let eventsContinuation: AsyncStream<TransportEvent>.Continuation
    private let node: String
    private let session: MCSession
    private let advertiser: MCNearbyServiceAdvertiser
    private let browser: MCNearbyServiceBrowser
    private let delegate: MultipeerDelegate
    private let multipeerEvents: AsyncStream<MultipeerEvent>
    private var nearbyPeers: Set<MCPeerID> = []
    private var peerTimers: [MCPeerID: Task<Void, any Error>] = [:]

    init(node: String) {
        let peerID = Self.persistedPeerID(named: node)
        let (multipeerEvents, multipeerContinuation) = AsyncStream.makeStream(of: MultipeerEvent.self)
        let delegate = MultipeerDelegate(continuation: multipeerContinuation)
        let session = MCSession(peer: peerID)
        let advertiser = MCNearbyServiceAdvertiser(peer: peerID, discoveryInfo: nil, serviceType: Self.serviceType)
        let browser = MCNearbyServiceBrowser(peer: peerID, serviceType: Self.serviceType)
        session.delegate = delegate
        advertiser.delegate = delegate
        browser.delegate = delegate
        (events, eventsContinuation) = AsyncStream.makeStream(of: TransportEvent.self)
        self.node = node
        self.session = session
        self.advertiser = advertiser
        self.browser = browser
        self.delegate = delegate
        self.multipeerEvents = multipeerEvents
    }

    func run() async {
        advertiser.startAdvertisingPeer()
        browser.startBrowsingForPeers()
        for await event in multipeerEvents {
            handle(event)
        }
        peerTimers.values.forEach { $0.cancel() }
        peerTimers.removeAll()
        nearbyPeers.removeAll()
        advertiser.stopAdvertisingPeer()
        browser.stopBrowsingForPeers()
        session.disconnect()
        eventsContinuation.finish()
    }

    func send(_ message: Message) {
        let neighbors = session.connectedPeers
        guard !neighbors.isEmpty else { return }
        do {
            try session.send(JSONEncoder().encode(message), toPeers: neighbors, with: .reliable)
        } catch {
            logger.error("send failed: \(error, privacy: .public)")
        }
    }

    private func handle(_ event: MultipeerEvent) {
        switch event {
        case .found(let peer):
            logger.info("found \(peer.displayName, privacy: .public)")
            nearbyPeers.insert(peer)
            inviteIfNeeded(peer)
        case .lost(let peer):
            logger.info("lost \(peer.displayName, privacy: .public)")
            nearbyPeers.remove(peer)
        case .invited(let peer, let reply):
            logger.info("invitation from \(peer.displayName, privacy: .public)")
            reply(true, session)
        case .changed(let peer, let state):
            peerTimers.removeValue(forKey: peer)?.cancel()
            switch state {
            case .connecting:
                logger.info("connecting \(peer.displayName, privacy: .public)")
                watchConnecting(peer)
            case .connected:
                logger.info("connected \(peer.displayName, privacy: .public)")
            case .notConnected:
                logger.info("not connected \(peer.displayName, privacy: .public)")
                scheduleReconnection(to: peer)
            @unknown default:
                break
            }
            publishNeighbors()
        case .received(let data, let peer):
            do {
                eventsContinuation.yield(.received(try JSONDecoder().decode(Message.self, from: data)))
            } catch {
                logger.error("decoding from \(peer.displayName, privacy: .public) failed: \(error, privacy: .public)")
            }
        }
    }

    private func inviteIfNeeded(_ peer: MCPeerID) {
        guard invites(peer),
              nearbyPeers.contains(peer),
              peerTimers[peer] == nil,
              !session.connectedPeers.contains(peer)
        else { return }
        logger.info("inviting \(peer.displayName, privacy: .public)")
        browser.invitePeer(peer, to: session, withContext: nil, timeout: Self.invitationTimeout)
        watchConnecting(peer)
    }

    private func watchConnecting(_ peer: MCPeerID) {
        schedule(after: Self.connectingTimeout, for: peer) {
            logger.notice("watchdog: \(peer.displayName, privacy: .public) stuck connecting")
            self.session.cancelConnectPeer(peer)
            self.scheduleReconnection(to: peer)
        }
    }

    private func scheduleReconnection(to peer: MCPeerID) {
        guard invites(peer) else { return }
        schedule(after: Self.reconnectDelay, for: peer) {
            self.inviteIfNeeded(peer)
        }
    }

    private func schedule(after delay: Duration, for peer: MCPeerID, _ action: @escaping () -> Void) {
        peerTimers[peer]?.cancel()
        peerTimers[peer] = Task {
            try await Task.sleep(for: delay)
            try Task.checkCancellation()
            peerTimers[peer] = nil
            action()
        }
    }

    private func invites(_ peer: MCPeerID) -> Bool {
        node > peer.displayName
    }

    private func publishNeighbors() {
        eventsContinuation.yield(.neighborsChanged(Set(session.connectedPeers.map(\.displayName))))
    }

    private static func persistedPeerID(named node: String) -> MCPeerID {
        let key = "peerID.\(node)"
        if let data = UserDefaults.standard.data(forKey: key),
           let peerID = try? NSKeyedUnarchiver.unarchivedObject(ofClass: MCPeerID.self, from: data) {
            return peerID
        }
        let peerID = MCPeerID(displayName: node)
        UserDefaults.standard.set(try? NSKeyedArchiver.archivedData(withRootObject: peerID, requiringSecureCoding: true), forKey: key)
        return peerID
    }
}

private enum MultipeerEvent {
    case found(MCPeerID)
    case lost(MCPeerID)
    case invited(by: MCPeerID, reply: (Bool, MCSession?) -> Void)
    case changed(MCPeerID, MCSessionState)
    case received(Data, from: MCPeerID)
}

private final class MultipeerDelegate: NSObject, MCSessionDelegate, MCNearbyServiceAdvertiserDelegate, MCNearbyServiceBrowserDelegate {
    private let continuation: AsyncStream<MultipeerEvent>.Continuation

    init(continuation: AsyncStream<MultipeerEvent>.Continuation) {
        self.continuation = continuation
    }

    func session(_ session: MCSession, peer peerID: MCPeerID, didChange state: MCSessionState) {
        continuation.yield(.changed(peerID, state))
    }

    func session(_ session: MCSession, didReceive data: Data, fromPeer peerID: MCPeerID) {
        continuation.yield(.received(data, from: peerID))
    }

    func session(_ session: MCSession, didReceive stream: InputStream, withName streamName: String, fromPeer peerID: MCPeerID) {}

    func session(_ session: MCSession, didStartReceivingResourceWithName resourceName: String, fromPeer peerID: MCPeerID, with progress: Progress) {}

    func session(_ session: MCSession, didFinishReceivingResourceWithName resourceName: String, fromPeer peerID: MCPeerID, at localURL: URL?, withError error: (any Error)?) {}

    func advertiser(_ advertiser: MCNearbyServiceAdvertiser, didReceiveInvitationFromPeer peerID: MCPeerID, withContext context: Data?, invitationHandler: @escaping (Bool, MCSession?) -> Void) {
        continuation.yield(.invited(by: peerID, reply: invitationHandler))
    }

    func advertiser(_ advertiser: MCNearbyServiceAdvertiser, didNotStartAdvertisingPeer error: any Error) {
        logger.error("advertising failed: \(error, privacy: .public)")
    }

    func browser(_ browser: MCNearbyServiceBrowser, foundPeer peerID: MCPeerID, withDiscoveryInfo info: [String: String]?) {
        continuation.yield(.found(peerID))
    }

    func browser(_ browser: MCNearbyServiceBrowser, lostPeer peerID: MCPeerID) {
        continuation.yield(.lost(peerID))
    }

    func browser(_ browser: MCNearbyServiceBrowser, didNotStartBrowsingForPeers error: any Error) {
        logger.error("browsing failed: \(error, privacy: .public)")
    }
}
