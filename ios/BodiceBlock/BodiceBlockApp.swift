// Basic Bodice Block, native iOS app (story 9.1): Measure, Steps, Pattern and Export over BodiceKit; the class notes
// (story 9.2) with the app's own Face ID key; the 3D person and Match my face (story 9.7). No web view: everything is
// drafted and matched on the device; only the encrypted notes files are fetched from the site.
import SwiftUI
import BodiceKit

@main
struct BodiceBlockApp: App {
    @State private var model = DraftModel(store: ProfileStore())
    @State private var person = PersonModel()

    var body: some Scene {
        WindowGroup {
            ContentView().environment(model).environment(person)
        }
    }
}

struct ContentView: View {
    @Environment(DraftModel.self) private var model
    @Environment(\.scenePhase) private var phase

    var body: some View {
        TabView {
            NavigationStack { MeasureView() }
                .tabItem { Label("Measure", systemImage: "ruler") }
            NavigationStack { DraftView() }
                .tabItem { Label("Draft", systemImage: "scissors") }
            NavigationStack { PersonView() }
                .tabItem { Label("3D", systemImage: "cube") }
            NavigationStack { ExportView() }
                .tabItem { Label("Export", systemImage: "square.and.arrow.up") }
            NavigationStack { NotesView() }
                .tabItem { Label("Notes", systemImage: "book.closed") }
        }
        .onChange(of: phase, initial: true) { _, now in if now == .active { model.readAgain() } }
    }
}
