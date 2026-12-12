enum TransportEvent: Sendable {
    case received(Message)
    case neighborsChanged(Set<String>)
}

protocol Transport: Sendable {
    var events: AsyncStream<TransportEvent> { get }
    func run() async
    func send(_ message: Message) async
    func setBluetoothSending(_ sending: Bool) async
}

extension Transport {
    func setBluetoothSending(_ sending: Bool) async {}
}
