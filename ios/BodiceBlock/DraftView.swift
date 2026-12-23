// The Draft tab, as the web's (story 9.7): the steps and the pattern of the chosen block or style, one at a time.
import SwiftUI

struct DraftView: View {
    @State private var part = "steps"
    var body: some View {
        VStack(spacing: 0) {
            Picker("Show", selection: $part) { Text("Steps").tag("steps"); Text("Pattern").tag("pattern") }
                .pickerStyle(.segmented).padding(.horizontal).padding(.vertical, 8).accessibilityIdentifier("draft-part")
            if part == "steps" { StepsView() } else { PatternView() }
        }
    }
}
