import Foundation
import Testing
@testable import PingPackKit

@MainActor
struct FriendBookTests {
    private let defaults: UserDefaults

    init() throws {
        defaults = try #require(UserDefaults(suiteName: UUID().uuidString))
    }

    @Test func addsScannedCodeOfAnotherNode() {
        let book = FriendBook(me: "B", defaults: defaults)

        #expect(book.code == "pingpack:B")
        #expect(book.add(code: "pingpack:C") == "C")
        #expect(book.ids == ["C"])
    }

    @Test(arguments: ["C", "https://example.com", "pingpack:", "pingpack:B"])
    func rejectsForeignOrOwnCodes(code: String) {
        let book = FriendBook(me: "B", defaults: defaults)

        #expect(book.add(code: code) == nil)
        #expect(book.ids.isEmpty)
    }

    @Test func normalizesManualIDsAndIgnoresDuplicates() {
        let book = FriendBook(me: "B", defaults: defaults)

        #expect(book.add(id: " c ") == "C")
        #expect(book.add(id: "a") == "A")
        #expect(book.add(id: "C") == "C")
        #expect(book.add(id: "b") == nil)
        #expect(book.add(id: "  ") == nil)
        #expect(book.ids == ["A", "C"])
    }

    @Test func keepsFriendsPerNodeAcrossRestarts() {
        #expect(FriendBook(me: "B", defaults: defaults).add(id: "C") == "C")
        let reopened = FriendBook(me: "B", defaults: defaults)

        #expect(reopened.ids == ["C"])
        #expect(FriendBook(me: "A", defaults: defaults).ids.isEmpty)

        reopened.remove("C")
        #expect(FriendBook(me: "B", defaults: defaults).ids.isEmpty)
    }

    @Test func carriesNamesInCodesAndKeepsThem() {
        let maria = FriendBook(me: "C", defaults: defaults)
        maria.myName = " Maria "
        #expect(maria.code == "pingpack:C:Maria")

        let book = FriendBook(me: "B", defaults: defaults)
        #expect(book.add(code: maria.code) == "C")
        #expect(book.add(code: "pingpack:A:Ana: din fata") == "A")
        #expect(book.name(of: "C") == "Maria")
        #expect(book.name(of: "A") == "Ana: din fata")
        #expect(FriendBook(me: "B", defaults: defaults).name(of: "C") == "Maria")

        book.remove("C")
        #expect(book.name(of: "C") == "C")
    }

    @Test func showsIDWhenNameIsMissing() {
        let book = FriendBook(me: "B", defaults: defaults)

        #expect(book.code == "pingpack:B")
        #expect(book.add(id: "c", name: "  ") == "C")
        #expect(book.name(of: "C") == "C")
    }

    @Test func mergesSenderAndTheirFriendsWhenTheyAddedMe() {
        let book = FriendBook(me: "B", defaults: defaults)

        book.merge(from: "A", name: "Ana", friends: ["B", "D"])

        #expect(book.ids == ["A", "D"])
        #expect(book.name(of: "A") == "Ana")
        #expect(FriendBook(me: "B", defaults: defaults).ids == ["A", "D"])
    }

    @Test func mergesTheGroupOfAFriend() {
        let book = FriendBook(me: "A", defaults: defaults)
        _ = book.add(id: "B")

        book.merge(from: "B", name: nil, friends: ["A", "C"])

        #expect(book.ids == ["B", "C"])
    }

    @Test func ignoresStrangers() {
        let book = FriendBook(me: "A", defaults: defaults)
        _ = book.add(id: "B")

        book.merge(from: "X", name: "Xenia", friends: ["C", "D"])

        #expect(book.ids == ["B"])
        #expect(book.name(of: "X") == "X")
    }

    @Test func keepsRemovedFriendsOutUntilAddedAgain() {
        let book = FriendBook(me: "A", defaults: defaults)
        _ = book.add(id: "B")
        _ = book.add(id: "C")
        book.remove("B")

        book.merge(from: "B", name: nil, friends: ["A"])
        book.merge(from: "C", name: nil, friends: ["B"])

        #expect(FriendBook(me: "A", defaults: defaults).ids == ["C"])
        #expect(book.add(id: "B") == "B")
        book.merge(from: "C", name: nil, friends: ["B", "D"])
        #expect(book.ids == ["B", "C", "D"])
    }

    @Test func joinsAThirdFriendIntoAnExistingPair() {
        let books = ["A", "B", "C"].map { FriendBook(me: $0, defaults: defaults) }
        _ = books[0].add(id: "B")
        _ = books[1].add(id: "A")
        _ = books[2].add(code: books[1].code)

        var announced: [[String]] = []
        while announced != books.map(\.ids) {
            announced = books.map(\.ids)
            for sender in books {
                for receiver in books where receiver !== sender {
                    receiver.merge(from: sender.me, name: nil, friends: sender.ids)
                }
            }
        }

        #expect(announced == [["B", "C"], ["A", "C"], ["A", "B"]])
    }
}
