// Basic Bodice Block, native iOS app (story 9.1): Measure, Steps, Pattern and Export over BodiceKit.
// No web view and no network: everything is drafted on the device.
import SwiftUI
import BodiceKit

@main
struct BodiceBlockApp: App {
    @State private var model = DraftModel(store: ProfileStore())

    var body: some Scene {
        WindowGroup {
            ContentView().environment(model)
        }
    }
}

struct ContentView: View {
    var body: some View {
        TabView {
            NavigationStack { MeasureView() }
                .tabItem { Label("Measure", systemImage: "ruler") }
            NavigationStack { StepsView() }
                .tabItem { Label("Steps", systemImage: "list.number") }
            NavigationStack { PatternView() }
                .tabItem { Label("Pattern", systemImage: "scissors") }
            NavigationStack { ExportView() }
                .tabItem { Label("Export", systemImage: "square.and.arrow.up") }
        }
    }
}
