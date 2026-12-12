import Foundation

struct FloodRouter {
    enum Reception: Equatable {
        case ignored
        case delivered(Message, relay: Message?)
    }

    static let seenCapacity = 1024

    private let node: String
    private var seenIDs: Set<UUID> = []
    private var seenOrder: [UUID] = []

    init(node: String) {
        self.node = node
    }

    mutating func send(_ message: Message) -> Message {
        markSeen(message.messageID)
        return message.passing(through: node, jumpTimes: message.jumpTimes)
    }

    mutating func receive(_ message: Message) -> Reception {
        guard message.origin != node, markSeen(message.messageID) else { return .ignored }
        let relay = message.jumpTimes > 0 ? message.passing(through: node, jumpTimes: message.jumpTimes - 1) : nil
        return .delivered(message.passing(through: node, jumpTimes: message.jumpTimes), relay: relay)
    }

    @discardableResult
    private mutating func markSeen(_ messageID: UUID) -> Bool {
        guard seenIDs.insert(messageID).inserted else { return false }
        seenOrder.append(messageID)
        if seenOrder.count > Self.seenCapacity {
            seenIDs.remove(seenOrder.removeFirst())
        }
        return true
    }
}

private extension Message {
    func passing(through node: String, jumpTimes: Int) -> Message {
        Message(
            messageID: messageID,
            jumpTimes: jumpTimes,
            kind: kind,
            origin: origin,
            path: path + [node],
            latitude: latitude,
            longitude: longitude,
            timestamp: timestamp,
            accuracy: accuracy,
            to: to,
            token: token
        )
    }
}
