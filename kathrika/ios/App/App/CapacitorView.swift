import SwiftUI
import Capacitor

/// Capacitor's screen, with the app's own plugins added.
class EditorViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(KathrikaPlugin())
        bridge?.registerPluginInstance(AdsPlugin())
    }
}

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        EditorViewController()
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}
