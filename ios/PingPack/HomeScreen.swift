import PingPackKit
import SwiftUI
import UserNotifications

struct HomeScreen: View {
    private static let positionInterval: Duration = .seconds(1)
    /// Harta de la gateway e veche după atâtea secunde: revine radarul.
    private static let mapTimeout: TimeInterval = 5
    private static let tokensInterval: Duration = .seconds(3)
    private static let friendsInterval: Duration = .seconds(20)

    @Binding var node: DemoNode
    @State private var mesh: MeshNode
    @State private var positioning: Positioning
    @State private var book: FriendBook
    @State private var ranging = NearbyRanging()
    @State private var addingFriend = false
    @State private var showingDemoSettings = false
    @State private var showingDestinations = false
    @State private var listExpanded = false
    @State private var inBackground = false
    @State private var backgroundThrottle = PositionThrottle()
    @Environment(\.scenePhase) private var scenePhase

    init(node: Binding<DemoNode>) {
        _node = node
        _mesh = State(initialValue: MeshNode(node: node.wrappedValue.rawValue))
        _positioning = State(initialValue: Positioning(simulated: node.wrappedValue.coordinate))
        _book = State(initialValue: FriendBook(me: node.wrappedValue.rawValue))
    }

    var body: some View {
        NavigationStack {
            VStack(alignment: .leading, spacing: 0) {
                HStack(alignment: .top) {
                    VStack(alignment: .leading, spacing: 8) {
                        Text("Gașca")
                            .font(.display(20, relativeTo: .title2))
                            .foregroundStyle(Color.ppPaper)
                            .accessibilityAddTraits(.isHeader)
                        ConnectionStatus(nearby: mesh.neighbors.count)
                    }
                    .fixedSize(horizontal: false, vertical: true)
                    Spacer()
                    Button("Setări demo", systemImage: "gearshape") {
                        showingDemoSettings = true
                    }
                    .labelStyle(.iconOnly)
                    .font(.title3)
                    .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
                    .accessibilityShowsLargeContentViewer()
                    .foregroundStyle(Color.ppMist300)
                    .frame(width: 48, height: 48)
                    .background(Color.ppNight800, in: .circle)
                    .overlay(Circle().strokeBorder(Color.ppNight700))
                }
                .padding(.horizontal, Brand.Space.xl)
                .padding(.top, Brand.Space.s)
                TimelineView(.periodic(from: .now, by: 1)) { context in
                    if let map = mesh.groupMap, let received = mesh.groupMapReceivedAt, context.date.timeIntervalSince(received) <= Self.mapTimeout {
                        GroupMapView(map: map, myID: node.rawValue, book: book, ranging: ranging, now: context.date)
                    } else {
                        Radar(book: book, lastSeen: mesh.lastSeen, me: positioning.current, heading: nil)
                    }
                }
                VStack(spacing: 0) {
                    friendsPanel
                    HStack(spacing: Brand.Space.m) {
                        Button("Scanează un prieten", systemImage: "qrcode.viewfinder") {
                            addingFriend = true
                        }
                        .labelStyle(.iconOnly)
                        .font(.title2)
                        .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
                        .accessibilityShowsLargeContentViewer()
                        .foregroundStyle(Color.ppPaper)
                        .frame(width: 56, height: 56)
                        .background(Color.ppNight800, in: .circle)
                        .overlay(Circle().strokeBorder(Color.ppNight700))
                        Button("Drum spre…", systemImage: "mappin.and.ellipse") {
                            showingDestinations = true
                        }
                        .labelStyle(.iconOnly)
                        .font(.title2)
                        .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
                        .accessibilityShowsLargeContentViewer()
                        .foregroundStyle(Color.ppPaper)
                        .frame(width: 56, height: 56)
                        .background(Color.ppNight800, in: .circle)
                        .overlay(Circle().strokeBorder(Color.ppNight700))
                        SOSButton { await send(.sos) }
                    }
                    .padding(.horizontal, 20)
                    .padding(.vertical, Brand.Space.m)
                }
                .background {
                    UnevenRoundedRectangle(topLeadingRadius: Brand.Radius.panel, topTrailingRadius: Brand.Radius.panel)
                        .fill(Color.ppNight900)
                        .stroke(Color.ppNight700)
                        .ignoresSafeArea(edges: .bottom)
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(Color.ppNight950)
            .toolbar(.hidden, for: .navigationBar)
            .navigationDestination(for: String.self) { id in
                FriendCompass(id: id, name: book.name(of: id), color: book.color(of: id), friend: mesh.lastSeen[id], me: positioning.current, heading: positioning.heading, ranging: ranging) {
                    await send(.sos)
                }
            }
        }
        .overlay(alignment: .top) {
            SOSBanner(alerts: mesh.sosAlerts, book: book)
        }
        .sheet(isPresented: $addingFriend) {
            AddFriendSheet(book: book)
        }
        .sheet(isPresented: $showingDestinations) {
            DestinationsSheet()
        }
        .sheet(isPresented: $showingDemoSettings) {
            DemoSettings(node: $node, mesh: mesh, positioning: positioning)
        }
        .sensoryFeedback(.warning, trigger: mesh.sosAlerts.count)
        .onChange(of: scenePhase, initial: true) {
            // „inactive” e doar o clipă (centrul de control, un apel), nu fundal
            guard scenePhase != .inactive else { return }
            inBackground = scenePhase == .background
            backgroundThrottle = PositionThrottle()
            Task { await mesh.setBackground(inBackground) }
        }
        .onChange(of: mesh.sosAlerts.count) {
            guard let alert = mesh.sosAlerts.last else { return }
            notify(sos: alert)
        }
        .onChange(of: mesh.peerTokens) {
            for (id, token) in mesh.peerTokens where book.ids.contains(id) {
                ranging.connect(id, token: token)
            }
        }
        .onChange(of: book.ids) {
            Task { await send(.friend, friends: book.ids, name: book.myName) }
        }
        .task {
            UIApplication.shared.isIdleTimerDisabled = true
            await mesh.run { message in
                guard message.kind == .friend, let friends = message.friends else { return }
                book.merge(from: message.origin, name: message.name, friends: friends)
            }
        }
        .task {
            await positioning.run()
        }
        .task {
            _ = try? await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound])
        }
        .task {
            while !Task.isCancelled {
                if !inBackground {
                    await send(.pos, ranges: uwbRanges())
                } else if backgroundThrottle.shouldSend(positioning.current, at: .now) {
                    await send(.pos)
                }
                try? await Task.sleep(for: Self.positionInterval)
            }
        }
        .task {
            while !Task.isCancelled {
                if !inBackground {
                    await offerNearbyTokens()
                }
                try? await Task.sleep(for: Self.tokensInterval)
            }
        }
        .task {
            while !Task.isCancelled {
                if !inBackground {
                    await send(.friend, friends: book.ids, name: book.myName)
                }
                try? await Task.sleep(for: Self.friendsInterval)
            }
        }
    }

    private func send(_ kind: Message.Kind, friends: [String]? = nil, name: String? = nil, ranges: [String: Double]? = nil) async {
        let position = positioning.current
        await mesh.send(kind, latitude: position.latitude, longitude: position.longitude, accuracy: positioning.accuracy, friends: friends, name: name, ranges: ranges)
    }

    /// Distanțele UWB proaspete până la prieteni, pentru harta de pe gateway.
    private func uwbRanges() -> [String: Double]? {
        let ranges = Dictionary(uniqueKeysWithValues: book.ids.compactMap { id in ranging.reading(for: id, at: .now).map { (id, $0.meters) } })
        return ranges.isEmpty ? nil : ranges
    }

    /// Notificare pentru SOS, vizibilă și cu ecranul blocat cât timp aplicația mai rulează.
    private func notify(sos alert: Message) {
        let content = UNMutableNotificationContent()
        content.title = "SOS de la \(book.name(of: alert.origin))"
        content.body = "Are nevoie de ajutor. Deschide PingPack ca să vezi unde e."
        content.sound = .defaultCritical
        content.interruptionLevel = .timeSensitive
        UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: alert.messageID.uuidString, content: content, trigger: nil))
    }

    /// Trimite tokenul UWB fiecărui prieten cu care încă nu măsurăm.
    private func offerNearbyTokens() async {
        let position = positioning.current
        for id in book.ids where ranging.reading(for: id, at: .now) == nil {
            guard let token = ranging.token(for: id) else { continue }
            await mesh.send(.ni, latitude: position.latitude, longitude: position.longitude, accuracy: positioning.accuracy, to: id, token: token)
        }
    }
}

private extension HomeScreen {
    /// Foaia de jos cu gașca: atingi sau tragi mânerul ca s-o mărești.
    @ViewBuilder
    var friendsPanel: some View {
        Capsule()
            .fill(Color.ppNight600)
            .frame(width: 36, height: 5)
            .frame(maxWidth: .infinity, minHeight: 28)
            .contentShape(.rect)
            .onTapGesture { withAnimation(Brand.Motion.sheet) { listExpanded.toggle() } }
            .gesture(DragGesture(minimumDistance: 10).onEnded { drag in
                withAnimation(Brand.Motion.sheet) { listExpanded = drag.predictedEndTranslation.height < 0 }
            })
            .accessibilityElement()
            .accessibilityLabel(listExpanded ? "Micșorează lista" : "Arată toată gașca")
            .accessibilityAddTraits(.isButton)
            .accessibilityAction { withAnimation(Brand.Motion.sheet) { listExpanded.toggle() } }
        if book.ids.isEmpty {
            VStack(alignment: .leading, spacing: Brand.Space.l) {
                Text("Gașca ta e goală")
                    .font(.headline)
                    .foregroundStyle(Color.ppPaper)
                Text("Scanează codul unui prieten. Apare pe marginea ecranului, exact în direcția în care e.")
                    .foregroundStyle(Color.ppMist300)
                    .fixedSize(horizontal: false, vertical: true)
                Button("Adaugă primul prieten") { addingFriend = true }
                    .buttonStyle(PillButtonStyle(fill: .ppPaper))
            }
            .padding(.horizontal, Brand.Space.xl)
            .padding(.bottom, Brand.Space.s)
        } else {
            Text(book.ids.count == 1 ? "1 prieten" : "\(book.ids.count) prieteni")
                .font(.headline)
                .foregroundStyle(Color.ppPaper)
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(.horizontal, Brand.Space.xl)
            FriendsList(book: book, lastSeen: mesh.lastSeen, me: positioning.current, heading: nil, ranging: ranging)
                .containerRelativeFrame(.vertical) { height, _ in height * (listExpanded ? 0.55 : 0.2) }
        }
    }
}

private struct ConnectionStatus: View {
    let nearby: Int

    var body: some View {
        HStack(spacing: 10) {
            Circle()
                .fill(nearby == 0 ? Color.clear : Color.ppCyan)
                .strokeBorder(nearby == 0 ? Color.ppMist400 : Color.ppCyan, lineWidth: 2)
                .frame(width: 12, height: 12)
            VStack(alignment: .leading, spacing: 1) {
                Text(nearby == 0 ? "Nimeni în rază" : "Conectat direct")
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(nearby == 0 ? Color.ppMist300 : Color.ppPaper)
                Text(nearby == 0 ? "Caut telefoane din jur, fără internet" : "\(nearby) \(nearby == 1 ? "telefon" : "telefoane") lângă tine · fără internet")
                    .font(.footnote.weight(.medium))
                    .foregroundStyle(Color.ppMist400)
            }
        }
        .accessibilityElement(children: .combine)
    }
}
