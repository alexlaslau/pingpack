import CoreLocation
import PingPackKit

@Observable
@MainActor
final class Positioning {
    var usesGPS = true
    private(set) var heading: CLLocationDirection?
    private var gps: Coordinate?
    private var gpsAccuracy: Double?
    private let simulated: Coordinate
    private let manager = CLLocationManager()
    private let delegate: LocationDelegate
    private let events: AsyncStream<LocationEvent>

    init(simulated: Coordinate) {
        let (events, continuation) = AsyncStream.makeStream(of: LocationEvent.self)
        self.simulated = simulated
        self.events = events
        delegate = LocationDelegate(continuation: continuation)
        manager.delegate = delegate
        manager.desiredAccuracy = kCLLocationAccuracyBest
        manager.headingFilter = 1
        // cu aplicația în fundal, poziția și Bluetooth-ul rămân pornite (bulina albastră sus)
        manager.allowsBackgroundLocationUpdates = true
        manager.showsBackgroundLocationIndicator = true
        manager.pausesLocationUpdatesAutomatically = false
    }

    var current: Coordinate {
        usesGPS ? gps ?? simulated : simulated
    }

    /// Raza de eroare a poziției, în metri; nil pentru poziția simulată.
    var accuracy: Double? {
        usesGPS && gps != nil ? gpsAccuracy : nil
    }

    func run() async {
        manager.requestWhenInUseAuthorization()
        manager.startUpdatingLocation()
        manager.startUpdatingHeading()
        for await event in events {
            switch event {
            case .moved(let coordinate, let accuracy):
                (gps, gpsAccuracy) = Self.smoothed(gps, gpsAccuracy, toward: coordinate, accuracy)
            case .turned(let degrees):
                heading = degrees
            }
        }
    }
}

extension Positioning {
    /// Medie ponderată după precizie: o poziție proastă mută puțin punctul, una bună îl mută mult.
    static func smoothed(_ old: Coordinate?, _ oldAccuracy: Double?, toward new: Coordinate, _ accuracy: Double) -> (Coordinate, Double) {
        guard let old, let oldAccuracy else { return (new, accuracy) }
        // eroarea veche crește în timp ce omul merge (~1 m pe actualizare)
        let previous = oldAccuracy + 1
        let weight = previous / (previous + accuracy)
        let blended = Coordinate(
            latitude: old.latitude + (new.latitude - old.latitude) * weight,
            longitude: old.longitude + (new.longitude - old.longitude) * weight
        )
        return (blended, previous * accuracy / (previous + accuracy))
    }
}

private enum LocationEvent {
    case moved(Coordinate, accuracy: Double)
    case turned(CLLocationDirection)
}

private final class LocationDelegate: NSObject, CLLocationManagerDelegate {
    private let continuation: AsyncStream<LocationEvent>.Continuation

    init(continuation: AsyncStream<LocationEvent>.Continuation) {
        self.continuation = continuation
    }

    func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        guard let location = locations.last, location.horizontalAccuracy >= 0 else { return }
        continuation.yield(.moved(Coordinate(latitude: location.coordinate.latitude, longitude: location.coordinate.longitude), accuracy: location.horizontalAccuracy))
    }

    func locationManager(_ manager: CLLocationManager, didUpdateHeading newHeading: CLHeading) {
        guard newHeading.headingAccuracy >= 0 else { return }
        // nordul geografic, ca bearing-ul calculat din coordonate; magnetic doar până avem o poziție
        continuation.yield(.turned(newHeading.trueHeading >= 0 ? newHeading.trueHeading : newHeading.magneticHeading))
    }
}
