import Foundation
import Testing
@testable import PingPackKit

struct MessageTests {
    private let messageID = UUID(uuid: (0x6F, 0x9A, 0x1C, 0x2E, 0x4B, 0x7D, 0x4E, 0x8F, 0x9A, 0x0B, 0x1C, 0x2D, 0x3E, 0x4F, 0x50, 0x61))

    private func contractJSON(type: String) -> Data {
        Data(#"{ "msgId": "\#(messageID.uuidString)", "jump_times": 5, "type": "\#(type)", "id": "A", "path": ["A", "B"], "lat": 44.43, "lon": 26.10, "ts": 1765000000 }"#.utf8)
    }

    @Test(arguments: [Message.Kind.pos, .sos])
    func decodesContractJSON(kind: Message.Kind) throws {
        let message = try JSONDecoder().decode(Message.self, from: contractJSON(type: kind.rawValue))

        #expect(message == Message(
            messageID: messageID,
            jumpTimes: 5,
            kind: kind,
            origin: "A",
            path: ["A", "B"],
            latitude: 44.43,
            longitude: 26.10,
            timestamp: 1765000000
        ))
    }

    @Test func encodesExactlyTheContractKeys() throws {
        let message = try JSONDecoder().decode(Message.self, from: contractJSON(type: "sos"))
        let encoder = JSONEncoder()
        encoder.outputFormatting = .sortedKeys

        let json = String(decoding: try encoder.encode(message), as: UTF8.self)

        #expect(json == #"{"id":"A","jump_times":5,"lat":44.43,"lon":26.1,"msgId":"\#(messageID.uuidString)","path":["A","B"],"ts":1765000000,"type":"sos"}"#)
    }

    @Test func roundTripsOptionalAccuracyAndToken() throws {
        let json = Data(#"{ "msgId": "\#(messageID.uuidString)", "jump_times": 5, "type": "ni", "id": "A", "path": [], "lat": 44.43, "lon": 26.10, "ts": 1765000000, "acc": 8.5, "to": "B", "token": "AAE=" }"#.utf8)
        let message = try JSONDecoder().decode(Message.self, from: json)

        #expect(message.kind == .ni)
        #expect(message.accuracy == 8.5)
        #expect(message.to == "B")
        #expect(message.token == "AAE=")
        #expect(try JSONDecoder().decode(Message.self, from: JSONEncoder().encode(message)) == message)
    }

    @Test func carriesFriendListAndSenderName() throws {
        let json = Data(#"{ "msgId": "\#(messageID.uuidString)", "jump_times": 5, "type": "friend", "id": "A", "path": [], "lat": 44.43, "lon": 26.10, "ts": 1765000000, "friends": ["B", "C"], "name": "Ana" }"#.utf8)
        let message = try JSONDecoder().decode(Message.self, from: json)
        let encoder = JSONEncoder()
        encoder.outputFormatting = .sortedKeys

        #expect(String(decoding: try encoder.encode(message), as: UTF8.self) == #"{"friends":["B","C"],"id":"A","jump_times":5,"lat":44.43,"lon":26.1,"msgId":"\#(messageID.uuidString)","name":"Ana","path":[],"ts":1765000000,"type":"friend"}"#)
    }

    @Test func rejectsUnknownType() {
        #expect(throws: DecodingError.self) {
            try JSONDecoder().decode(Message.self, from: contractJSON(type: "chat"))
        }
    }
}
