import Foundation

/// Coada de mesaje pentru o legătură Bluetooth: SOS-ul trece în față, iar când e plină cad pozițiile cele mai vechi.
struct OutgoingQueue {
    static let capacity = 50

    private(set) var messages: [Message] = []

    mutating func push(_ message: Message) {
        if message.kind == .sos {
            messages.insert(message, at: messages.firstIndex { $0.kind != .sos } ?? messages.endIndex)
        } else {
            messages.append(message)
        }
        while messages.count > Self.capacity, let oldest = messages.firstIndex(where: { $0.kind != .sos }) {
            messages.remove(at: oldest)
        }
    }

    mutating func pop() -> Message? {
        messages.isEmpty ? nil : messages.removeFirst()
    }
}

/// Bucăți de mesaj pentru Bluetooth: primul octet spune ce e bucata, restul e conținutul.
enum BluetoothFrame {
    static let more: UInt8 = 1
    static let last: UInt8 = 2
    static let hello: UInt8 = 3

    static func chunks(of data: Data, size: Int) -> [Data] {
        let payload = max(1, size - 1)
        var chunks: [Data] = []
        var offset = data.startIndex
        repeat {
            let end = min(offset + payload, data.endIndex)
            chunks.append(Data([end == data.endIndex ? last : more]) + data[offset..<end])
            offset = end
        } while offset < data.endIndex
        return chunks
    }

    static func hello(from node: String) -> Data {
        Data([hello]) + Data(node.utf8)
    }
}

/// Lipește bucățile la loc; dă mesajul întreg la ultima bucată.
struct FrameAssembler {
    enum Output: Equatable {
        case message(Data)
        case hello(String)
    }

    private static let maximumSize = 16 * 1024
    private var buffer = Data()

    mutating func add(_ frame: Data) -> Output? {
        guard let kind = frame.first else { return nil }
        let body = frame.dropFirst()
        switch kind {
        case BluetoothFrame.hello:
            return .hello(String(decoding: body, as: UTF8.self))
        case BluetoothFrame.more:
            buffer.append(body)
            if buffer.count > Self.maximumSize { buffer.removeAll() }
            return nil
        case BluetoothFrame.last:
            defer { buffer.removeAll() }
            return .message(buffer + body)
        default:
            return nil
        }
    }
}
