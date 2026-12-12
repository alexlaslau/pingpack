@preconcurrency import CoreBluetooth
import Foundation
import os

private let logger = Logger(subsystem: "PingPack", category: "bluetooth")

/// Mesh prin Bluetooth Low Energy, pentru când aplicația e în fundal.
/// Fiecare dispozitiv e și peripheral (face reclamă, primește scrieri, trimite notificări), și central (caută și se conectează).
/// Între doi vecini rămâne o singură legătură: se conectează doar cel cu numele mai mare, ca la Multipeer.
actor BluetoothTransport: Transport {
    private static let serviceID = CBUUID(string: "6E2B7A10-5C1F-4F3B-9E6A-5050494E4701")
    private static let inboxID = CBUUID(string: "6E2B7A11-5C1F-4F3B-9E6A-5050494E4701")
    private static let outboxID = CBUUID(string: "6E2B7A12-5C1F-4F3B-9E6A-5050494E4701")
    private static let nameID = CBUUID(string: "6E2B7A13-5C1F-4F3B-9E6A-5050494E4701")

    private enum LinkID: Hashable {
        /// Eu sunt central, el e peripheral.
        case peripheral(UUID)
        /// El e central, eu sunt peripheral.
        case central(UUID)
    }

    private struct Link {
        var peer: String?
        var queue = OutgoingQueue()
        var pendingFrames: [Data] = []
        var assembler = FrameAssembler()
    }

    nonisolated let events: AsyncStream<TransportEvent>
    private let eventsContinuation: AsyncStream<TransportEvent>.Continuation
    private let node: String
    /// Pe telefon, mesajele pleacă pe Bluetooth doar cu aplicația în fundal; Mac-ul trimite mereu.
    private var sending: Bool
    private let central: CBCentralManager
    private let peripheralManager: CBPeripheralManager
    private let delegate: BluetoothDelegate
    private let bluetoothEvents: AsyncStream<BluetoothEvent>
    private let inbox: CBMutableCharacteristic
    private let outbox: CBMutableCharacteristic
    private var links: [LinkID: Link] = [:]
    private var peripherals: [UUID: CBPeripheral] = [:]
    private var inboxes: [UUID: CBCharacteristic] = [:]
    private var centrals: [UUID: CBCentral] = [:]

    init(node: String, sending: Bool) {
        let (bluetoothEvents, continuation) = AsyncStream.makeStream(of: BluetoothEvent.self)
        let delegate = BluetoothDelegate(continuation: continuation)
        let queue = DispatchQueue(label: "PingPack.bluetooth")
        (events, eventsContinuation) = AsyncStream.makeStream(of: TransportEvent.self)
        self.node = node
        self.sending = sending
        self.delegate = delegate
        self.bluetoothEvents = bluetoothEvents
        inbox = CBMutableCharacteristic(type: Self.inboxID, properties: [.write, .writeWithoutResponse], value: nil, permissions: [.writeable])
        outbox = CBMutableCharacteristic(type: Self.outboxID, properties: [.notify], value: nil, permissions: [.readable])
        central = CBCentralManager(delegate: delegate, queue: queue)
        peripheralManager = CBPeripheralManager(delegate: delegate, queue: queue)
    }

    func run() async {
        for await event in bluetoothEvents {
            handle(event)
        }
        central.stopScan()
        peripheralManager.stopAdvertising()
        peripherals.values.forEach(central.cancelPeripheralConnection)
        eventsContinuation.finish()
    }

    func setSending(_ sending: Bool) {
        self.sending = sending
        if !sending {
            for id in links.keys { links[id]?.queue = OutgoingQueue() }
        }
    }

    func send(_ message: Message) {
        // tokenurile UWB n-au rost în fundal, iar UWB nu merge oricum acolo
        guard sending, message.kind != .ni else { return }
        for (id, link) in links where link.peer != nil {
            links[id]?.queue.push(message)
            pump(id)
        }
    }

    private func handle(_ event: BluetoothEvent) {
        switch event {
        case .centralState(let state):
            guard state == .poweredOn else { return }
            central.scanForPeripherals(withServices: [Self.serviceID])
        case .peripheralState(let state):
            guard state == .poweredOn else { return }
            let name = CBMutableCharacteristic(type: Self.nameID, properties: [.read], value: Data(node.utf8), permissions: [.readable])
            let service = CBMutableService(type: Self.serviceID, primary: true)
            service.characteristics = [inbox, outbox, name]
            peripheralManager.removeAllServices()
            peripheralManager.add(service)
            peripheralManager.startAdvertising([CBAdvertisementDataServiceUUIDsKey: [Self.serviceID]])
        case .discovered(let peripheral):
            guard peripherals[peripheral.identifier] == nil else { return }
            peripherals[peripheral.identifier] = peripheral
            peripheral.delegate = delegate
            central.connect(peripheral)
        case .connected(let peripheral):
            links[.peripheral(peripheral.identifier)] = Link()
            peripheral.discoverServices([Self.serviceID])
        case .disconnected(let peripheral):
            links[.peripheral(peripheral.identifier)] = nil
            inboxes[peripheral.identifier] = nil
            publishNeighbors()
            // o conectare în așteptare nu expiră: iOS o reface singur când telefonul revine în rază
            if peripherals[peripheral.identifier] != nil { central.connect(peripheral) }
        case .discoveredServices(let peripheral):
            guard let service = peripheral.services?.first(where: { $0.uuid == Self.serviceID }) else { return }
            peripheral.discoverCharacteristics([Self.inboxID, Self.outboxID, Self.nameID], for: service)
        case .discoveredCharacteristics(let peripheral, let characteristics):
            for characteristic in characteristics {
                switch characteristic.uuid {
                case Self.inboxID: inboxes[peripheral.identifier] = characteristic
                case Self.nameID: peripheral.readValue(for: characteristic)
                case Self.outboxID: peripheral.setNotifyValue(true, for: characteristic)
                default: break
                }
            }
        case .value(let peripheral, let uuid, let data):
            if uuid == Self.nameID {
                identify(peripheral, as: String(decoding: data, as: UTF8.self))
            } else if uuid == Self.outboxID {
                receive(data, on: .peripheral(peripheral.identifier))
            }
        case .readyToWrite(let peripheral):
            pump(.peripheral(peripheral.identifier))
        case .subscribed(let central):
            centrals[central.identifier] = central
            if links[.central(central.identifier)] == nil { links[.central(central.identifier)] = Link() }
        case .unsubscribed(let central):
            centrals[central.identifier] = nil
            links[.central(central.identifier)] = nil
            publishNeighbors()
        case .written(let central, let data):
            if links[.central(central.identifier)] == nil { links[.central(central.identifier)] = Link() }
            receive(data, on: .central(central.identifier))
        case .readyToUpdate:
            links.keys.filter { if case .central = $0 { true } else { false } }.forEach(pump)
        }
    }

    private func identify(_ peripheral: CBPeripheral, as peer: String) {
        // legătura o face doar cel cu numele mai mare; celălalt așteaptă să fie conectat
        guard node > peer else {
            logger.info("leaving link to \(peer, privacy: .public) for them to make")
            peripherals[peripheral.identifier] = nil
            links[.peripheral(peripheral.identifier)] = nil
            central.cancelPeripheralConnection(peripheral)
            return
        }
        logger.info("linked to \(peer, privacy: .public)")
        links[.peripheral(peripheral.identifier)]?.peer = peer
        links[.peripheral(peripheral.identifier)]?.pendingFrames.append(BluetoothFrame.hello(from: node))
        pump(.peripheral(peripheral.identifier))
        publishNeighbors()
    }

    private func receive(_ frame: Data, on id: LinkID) {
        guard let output = links[id]?.assembler.add(frame) else { return }
        switch output {
        case .hello(let peer):
            logger.info("hello from \(peer, privacy: .public)")
            links[id]?.peer = peer
            publishNeighbors()
        case .message(let data):
            guard let peer = links[id]?.peer else { return }
            do {
                eventsContinuation.yield(.received(try JSONDecoder().decode(Message.self, from: data)))
            } catch {
                logger.error("decoding from \(peer, privacy: .public) failed: \(error, privacy: .public)")
            }
        }
    }

    /// Trimite cât lasă Bluetooth-ul acum; restul pleacă la următorul „ready”.
    private func pump(_ id: LinkID) {
        while var link = links[id] {
            if link.pendingFrames.isEmpty {
                guard let message = link.queue.pop(), let data = try? JSONEncoder().encode(message) else { return }
                link.pendingFrames = BluetoothFrame.chunks(of: data, size: chunkSize(for: id))
            }
            guard let frame = link.pendingFrames.first, write(frame, on: id) else {
                links[id] = link
                return
            }
            link.pendingFrames.removeFirst()
            links[id] = link
        }
    }

    private func write(_ frame: Data, on id: LinkID) -> Bool {
        switch id {
        case .peripheral(let uuid):
            guard let peripheral = peripherals[uuid], let inbox = inboxes[uuid], peripheral.canSendWriteWithoutResponse else { return false }
            peripheral.writeValue(frame, for: inbox, type: .withoutResponse)
            return true
        case .central(let uuid):
            guard let central = centrals[uuid] else { return false }
            return peripheralManager.updateValue(frame, for: outbox, onSubscribedCentrals: [central])
        }
    }

    private func chunkSize(for id: LinkID) -> Int {
        switch id {
        case .peripheral(let uuid): peripherals[uuid]?.maximumWriteValueLength(for: .withoutResponse) ?? 20
        case .central(let uuid): centrals[uuid]?.maximumUpdateValueLength ?? 20
        }
    }

    private func publishNeighbors() {
        eventsContinuation.yield(.neighborsChanged(Set(links.values.compactMap(\.peer))))
    }
}

private enum BluetoothEvent {
    case centralState(CBManagerState)
    case peripheralState(CBManagerState)
    case discovered(CBPeripheral)
    case connected(CBPeripheral)
    case disconnected(CBPeripheral)
    case discoveredServices(CBPeripheral)
    case discoveredCharacteristics(CBPeripheral, [CBCharacteristic])
    case value(CBPeripheral, CBUUID, Data)
    case readyToWrite(CBPeripheral)
    case subscribed(CBCentral)
    case unsubscribed(CBCentral)
    case written(CBCentral, Data)
    case readyToUpdate
}

private final class BluetoothDelegate: NSObject, CBCentralManagerDelegate, CBPeripheralManagerDelegate, CBPeripheralDelegate {
    private let continuation: AsyncStream<BluetoothEvent>.Continuation

    init(continuation: AsyncStream<BluetoothEvent>.Continuation) {
        self.continuation = continuation
    }

    func centralManagerDidUpdateState(_ central: CBCentralManager) {
        continuation.yield(.centralState(central.state))
    }

    func centralManager(_ central: CBCentralManager, didDiscover peripheral: CBPeripheral, advertisementData: [String: Any], rssi RSSI: NSNumber) {
        continuation.yield(.discovered(peripheral))
    }

    func centralManager(_ central: CBCentralManager, didConnect peripheral: CBPeripheral) {
        continuation.yield(.connected(peripheral))
    }

    func centralManager(_ central: CBCentralManager, didFailToConnect peripheral: CBPeripheral, error: (any Error)?) {
        continuation.yield(.disconnected(peripheral))
    }

    func centralManager(_ central: CBCentralManager, didDisconnectPeripheral peripheral: CBPeripheral, error: (any Error)?) {
        continuation.yield(.disconnected(peripheral))
    }

    func peripheral(_ peripheral: CBPeripheral, didDiscoverServices error: (any Error)?) {
        continuation.yield(.discoveredServices(peripheral))
    }

    func peripheral(_ peripheral: CBPeripheral, didDiscoverCharacteristicsFor service: CBService, error: (any Error)?) {
        continuation.yield(.discoveredCharacteristics(peripheral, service.characteristics ?? []))
    }

    func peripheral(_ peripheral: CBPeripheral, didUpdateValueFor characteristic: CBCharacteristic, error: (any Error)?) {
        guard let value = characteristic.value else { return }
        continuation.yield(.value(peripheral, characteristic.uuid, value))
    }

    func peripheralIsReady(toSendWriteWithoutResponse peripheral: CBPeripheral) {
        continuation.yield(.readyToWrite(peripheral))
    }

    func peripheralManagerDidUpdateState(_ peripheral: CBPeripheralManager) {
        continuation.yield(.peripheralState(peripheral.state))
    }

    func peripheralManager(_ peripheral: CBPeripheralManager, central: CBCentral, didSubscribeTo characteristic: CBCharacteristic) {
        continuation.yield(.subscribed(central))
    }

    func peripheralManager(_ peripheral: CBPeripheralManager, central: CBCentral, didUnsubscribeFrom characteristic: CBCharacteristic) {
        continuation.yield(.unsubscribed(central))
    }

    func peripheralManager(_ peripheral: CBPeripheralManager, didReceiveWrite requests: [CBATTRequest]) {
        for request in requests {
            if let value = request.value { continuation.yield(.written(request.central, value)) }
        }
        if let first = requests.first { peripheral.respond(to: first, withResult: .success) }
    }

    func peripheralManagerIsReady(toUpdateSubscribers peripheral: CBPeripheralManager) {
        continuation.yield(.readyToUpdate)
    }
}
