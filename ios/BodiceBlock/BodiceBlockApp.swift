// Basic Bodice Block, native iOS app (story 9.1): Measure, Steps, Pattern and Export over BodiceKit; the class notes
// (story 9.2) with the app's own Face ID key. No web view: everything is drafted on the device; only the encrypted notes
// files are fetched from the site.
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
            NavigationStack { NotesView() }
                .tabItem { Label("Notes", systemImage: "book.closed") }
        }
    }
}
