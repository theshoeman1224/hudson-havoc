import SwiftUI
import Capacitor

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context _: Context) -> CAPBridgeViewController {
        CAPBridgeViewController()
    }

    public func updateUIViewController(_: CAPBridgeViewController, context _: Context) {
        // The bridge owns its state. This view has no SwiftUI properties to synchronize.
    }
}
