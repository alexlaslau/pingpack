import Foundation

@Observable
@MainActor
public final class FriendBook {
    private static let codePrefix = "pingpack:"
    private static let myNameKey = "myName"

    public private(set) var ids: [String]
    public private(set) var names: [String: String]
    public var myName: String {
        didSet { defaults.set(myName, forKey: Self.myNameKey) }
    }
    public let me: String
    private let defaults: UserDefaults
    private let idsKey: String
    private let namesKey: String
    private let removedKey: String
    private var removed: Set<String>

    public init(me: String, defaults: UserDefaults = .standard) {
        self.me = me
        self.defaults = defaults
        idsKey = "friends.\(me)"
        namesKey = "friendNames.\(me)"
        removedKey = "removedFriends.\(me)"
        ids = defaults.stringArray(forKey: idsKey) ?? []
        names = defaults.dictionary(forKey: namesKey) as? [String: String] ?? [:]
        myName = defaults.string(forKey: Self.myNameKey) ?? ""
        removed = Set(defaults.stringArray(forKey: removedKey) ?? [])
    }

    public var code: String {
        let name = myName.trimmingCharacters(in: .whitespacesAndNewlines)
        return Self.codePrefix + (name.isEmpty ? me : "\(me):\(name)")
    }

    public func name(of id: String) -> String {
        names[id] ?? id
    }

    public func add(code: String) -> String? {
        guard code.hasPrefix(Self.codePrefix) else { return nil }
        let parts = code.dropFirst(Self.codePrefix.count).split(separator: ":", maxSplits: 1)
        guard let id = parts.first else { return nil }
        return add(id: String(id), name: parts.dropFirst().first.map(String.init))
    }

    public func add(id: String, name: String? = nil) -> String? {
        guard let id = include(id, name: name) else { return nil }
        if removed.remove(id) != nil {
            defaults.set(Array(removed), forKey: removedKey)
        }
        return id
    }

    public func merge(from sender: String, name: String?, friends: [String]) {
        guard !removed.contains(sender), friends.contains(me) || ids.contains(sender) else { return }
        for id in friends where !removed.contains(id) {
            _ = include(id, name: nil)
        }
        _ = include(sender, name: name)
    }

    public func remove(_ id: String) {
        ids.removeAll { $0 == id }
        names[id] = nil
        removed.insert(id)
        defaults.set(ids, forKey: idsKey)
        defaults.set(names, forKey: namesKey)
        defaults.set(Array(removed), forKey: removedKey)
    }

    private func include(_ id: String, name: String?) -> String? {
        let id = id.trimmingCharacters(in: .whitespacesAndNewlines).uppercased()
        guard !id.isEmpty, id != me else { return nil }
        if !ids.contains(id) {
            ids = (ids + [id]).sorted()
            defaults.set(ids, forKey: idsKey)
        }
        if let name = name?.trimmingCharacters(in: .whitespacesAndNewlines), !name.isEmpty {
            names[id] = name
            defaults.set(names, forKey: namesKey)
        }
        return id
    }
}
