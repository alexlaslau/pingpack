import Testing
import PingPackKit

struct ContinuousAngleTests {
    @Test(arguments: [(359.0, 1.0, 2.0), (1, 359, -2), (0, 180, 180), (0, -180, 180)])
    func turnsTheShortestWay(from start: Double, toward target: Double, by expected: Double) {
        var angle = ContinuousAngle()
        angle.turn(toward: start)
        let before = angle.degrees

        angle.turn(toward: target)

        #expect(angle.degrees - before == expected)
    }
}
