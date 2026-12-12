import Testing
@testable import PingPackKit

@MainActor
struct MeshNodeTests {
    private let network = InMemoryNetwork(links: ["A": ["B"], "B": ["A", "C"], "C": ["B"]])

    private func join(_ node: String) -> MeshNode {
        MeshNode(node: node, transport: network.join(node))
    }

    @Test(.timeLimit(.minutes(1))) func floodsSOSFromAThroughBToCOnce() async {
        let (a, b, c) = (join("A"), join("B"), join("C"))
        let (deliveriesToC, deliverToC) = AsyncStream.makeStream(of: Message.self)

        await withDiscardingTaskGroup { group in
            group.addTask { await a.run() }
            group.addTask { await b.run() }
            group.addTask { await c.run { deliverToC.yield($0) } }
            await a.send(.sos, latitude: 44.43, longitude: 26.10)
            for await _ in deliveriesToC {
                break
            }
            network.shutDown()
        }

        #expect(a.sosAlerts.isEmpty)
        #expect(b.sosAlerts.map(\.path) == [["A", "B"]])
        #expect(c.sosAlerts.map(\.path) == [["A", "B", "C"]])
        #expect(c.lastSeen["A"]?.kind == .sos)
    }

    @Test(.timeLimit(.minutes(1))) func keepsUWBTokensOnlyForTheirRecipient() async {
        let (a, b, c) = (join("A"), join("B"), join("C"))
        let (deliveriesToC, deliverToC) = AsyncStream.makeStream(of: Message.self)

        await withDiscardingTaskGroup { group in
            group.addTask { await a.run() }
            group.addTask { await b.run() }
            group.addTask { await c.run { deliverToC.yield($0) } }
            await a.send(.ni, latitude: 44.43, longitude: 26.10, to: "C", token: "dG9rZW4=")
            for await _ in deliveriesToC {
                break
            }
            network.shutDown()
        }

        #expect(b.peerTokens.isEmpty)
        #expect(c.peerTokens == ["A": "dG9rZW4="])
    }

    @Test func reportsLinkedNodesAsNeighbors() async {
        let nodes = [join("A"), join("B"), join("C")]
        network.shutDown()

        await withDiscardingTaskGroup { group in
            for node in nodes {
                group.addTask { await node.run() }
            }
        }

        #expect(nodes.map(\.neighbors) == [["B"], ["A", "C"], ["B"]])
    }
}
