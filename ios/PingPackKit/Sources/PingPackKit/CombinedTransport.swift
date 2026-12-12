/// Multipeer + Bluetooth ca un singur transport. Același mesaj poate veni pe ambele căi; `FloodRouter` îl păstrează o dată, după `msgId`.
struct CombinedTransport: Transport {
    let events: AsyncStream<TransportEvent>
    private let continuation: AsyncStream<TransportEvent>.Continuation
    private let multipeer: MultipeerTransport
    private let bluetooth: BluetoothTransport

    init(multipeer: MultipeerTransport, bluetooth: BluetoothTransport) {
        (events, continuation) = AsyncStream.makeStream(of: TransportEvent.self)
        self.multipeer = multipeer
        self.bluetooth = bluetooth
    }

    func run() async {
        let neighbors = NeighborUnion()
        await withDiscardingTaskGroup { group in
            group.addTask { await multipeer.run() }
            group.addTask { await bluetooth.run() }
            for (index, transport) in [multipeer.events, bluetooth.events].enumerated() {
                group.addTask {
                    for await event in transport {
                        switch event {
                        case .received:
                            continuation.yield(event)
                        case .neighborsChanged(let names):
                            continuation.yield(.neighborsChanged(await neighbors.set(names, at: index)))
                        }
                    }
                }
            }
        }
        continuation.finish()
    }

    func send(_ message: Message) async {
        await multipeer.send(message)
        await bluetooth.send(message)
    }

    func setBluetoothSending(_ sending: Bool) async {
        await bluetooth.setSending(sending)
    }
}

private actor NeighborUnion {
    private var sets: [Int: Set<String>] = [:]

    func set(_ names: Set<String>, at index: Int) -> Set<String> {
        sets[index] = names
        return sets.values.reduce([], { $0.union($1) })
    }
}
