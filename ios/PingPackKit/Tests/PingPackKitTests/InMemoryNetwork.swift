@testable import PingPackKit

@MainActor
final class InMemoryNetwork {
    private let links: [String: Set<String>]
    private var continuations: [String: AsyncStream<TransportEvent>.Continuation] = [:]

    init(links: [String: Set<String>]) {
        self.links = links
    }

    func join(_ node: String) -> InMemoryTransport {
        let (events, continuation) = AsyncStream.makeStream(of: TransportEvent.self)
        continuations[node] = continuation
        publishNeighbors()
        return InMemoryTransport(node: node, network: self, events: events)
    }

    func deliver(_ message: Message, from node: String) {
        for neighbor in neighbors(of: node) {
            continuations[neighbor]?.yield(.received(message))
        }
    }

    func shutDown() {
        continuations.values.forEach { $0.finish() }
    }

    private func neighbors(of node: String) -> Set<String> {
        links[node, default: []].intersection(continuations.keys)
    }

    private func publishNeighbors() {
        for (node, continuation) in continuations {
            continuation.yield(.neighborsChanged(neighbors(of: node)))
        }
    }
}

struct InMemoryTransport: Transport {
    let node: String
    let network: InMemoryNetwork
    let events: AsyncStream<TransportEvent>

    func run() async {}

    func send(_ message: Message) async {
        await network.deliver(message, from: node)
    }
}
