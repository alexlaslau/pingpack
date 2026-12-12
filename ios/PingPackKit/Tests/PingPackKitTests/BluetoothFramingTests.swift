import Foundation
import Testing
@testable import PingPackKit

struct BluetoothFramingTests {
    private func message(_ kind: Message.Kind, _ origin: String = "A") -> Message {
        Message(messageID: UUID(), jumpTimes: 5, kind: kind, origin: origin, path: [], latitude: 44.43, longitude: 26.10, timestamp: 1765000000)
    }

    @Test func sosJumpsAheadOfPositionsButKeepsOrderAmongSOS() {
        var queue = OutgoingQueue()
        let (pos1, sos1, pos2, sos2) = (message(.pos), message(.sos), message(.pos), message(.sos))
        [pos1, sos1, pos2, sos2].forEach { queue.push($0) }

        #expect(queue.messages.map(\.messageID) == [sos1, sos2, pos1, pos2].map(\.messageID))
    }

    @Test func fullQueueDropsOldestPositionNeverSOS() {
        var queue = OutgoingQueue()
        let sos = message(.sos)
        queue.push(sos)
        let positions = (0..<OutgoingQueue.capacity).map { _ in message(.pos) }
        positions.forEach { queue.push($0) }

        #expect(queue.messages.count == OutgoingQueue.capacity)
        #expect(queue.messages.first?.messageID == sos.messageID)
        #expect(!queue.messages.contains { $0.messageID == positions[0].messageID })
    }

    @Test func chunksReassembleToTheOriginal() throws {
        let data = try JSONEncoder().encode(message(.sos))
        let chunks = BluetoothFrame.chunks(of: data, size: 20)
        var assembler = FrameAssembler()

        let outputs = chunks.compactMap { assembler.add($0) }

        #expect(chunks.count > 1)
        #expect(chunks.allSatisfy { $0.count <= 20 })
        #expect(outputs == [.message(data)])
    }

    @Test func helloCarriesTheNodeName() {
        var assembler = FrameAssembler()

        #expect(assembler.add(BluetoothFrame.hello(from: "MAC")) == .hello("MAC"))
    }
}
