import Foundation
import Network
import os
import PingPackKit

private let logger = Logger(subsystem: "PingPack", category: "gateway")

@Observable
@MainActor
final class DashboardServer {
    enum Status {
        case starting
        case listening
        case failed(any Error)
    }

    private enum Event {
        case listenerChanged(NWListener.State)
        case clientArrived(NWConnection)
        case clientClosed(NWConnection)
    }

    private static let textFrame = NWConnection.ContentContext(
        identifier: "message",
        metadata: [NWProtocolWebSocket.Metadata(opcode: .text)]
    )

    let port: NWEndpoint.Port
    private(set) var status = Status.starting
    private var clients: [NWConnection] = []
    private let queue = DispatchQueue(label: "PingPack.gateway")

    var clientCount: Int { clients.count }

    init(port: NWEndpoint.Port) {
        self.port = port
    }

    func run() async {
        let parameters = NWParameters.tcp
        parameters.defaultProtocolStack.applicationProtocols.insert(NWProtocolWebSocket.Options(), at: 0)
        parameters.requiredInterfaceType = .loopback
        let listener: NWListener
        do {
            listener = try NWListener(using: parameters, on: port)
        } catch {
            fail(with: error)
            return
        }
        let (events, continuation) = AsyncStream.makeStream(of: Event.self)
        listener.stateUpdateHandler = { continuation.yield(.listenerChanged($0)) }
        listener.newConnectionHandler = { continuation.yield(.clientArrived($0)) }
        listener.start(queue: queue)
        for await event in events {
            switch event {
            case .listenerChanged(.ready):
                status = .listening
                logger.info("server pornit pe localhost:\(self.port.rawValue)")
            case .listenerChanged(.failed(let error)):
                fail(with: error)
                listener.cancel()
            case .listenerChanged:
                break
            case .clientArrived(let connection):
                clients.append(connection)
                logger.info("client conectat, \(self.clients.count) în total")
                connection.start(queue: queue)
                Self.watchForClose(of: connection, reporting: continuation)
            case .clientClosed(let connection):
                connection.cancel()
                clients.removeAll { $0 === connection }
                logger.info("client deconectat, \(self.clients.count) în total")
            }
        }
        listener.cancel()
        clients.forEach { $0.cancel() }
    }

    func broadcast(_ message: Message) {
        guard let data = try? JSONEncoder().encode(message) else { return }
        for client in clients {
            client.send(content: data, contentContext: Self.textFrame, completion: .idempotent)
        }
    }

    private func fail(with error: any Error) {
        status = .failed(error)
        logger.error("server oprit: \(error, privacy: .public)")
    }

    private nonisolated static func watchForClose(of connection: NWConnection, reporting continuation: AsyncStream<Event>.Continuation) {
        connection.receiveMessage { content, _, _, error in
            if error == nil, content != nil {
                watchForClose(of: connection, reporting: continuation)
            } else {
                continuation.yield(.clientClosed(connection))
            }
        }
    }
}
