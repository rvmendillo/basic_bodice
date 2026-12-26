// The app lock (story 9.10): Face ID, or the iPhone's passcode, before anything of the app shows. The lock is the
// first view drawn at launch; a cover hides the app in the app switcher; leaving for the Home Screen locks it again
// once "Lock after" has passed (Immediately by default). Nothing is stored for it but that one setting.
import SwiftUI
import LocalAuthentication

@MainActor @Observable final class AppLock {
    static let afterKey = "lockAfterSeconds"
    private(set) var locked: Bool
    private(set) var busy = false
    private(set) var problem: String?
    /// False when the iPhone has no passcode: the app cannot be locked, and says why.
    let available: Bool
    @ObservationIgnored private var left: Date?
    @ObservationIgnored private let defaults: UserDefaults

    init(defaults: UserDefaults = .standard, available: Bool? = nil) {
        self.defaults = defaults
        #if DEBUG
        let skip = ProcessInfo.processInfo.environment["UITEST_NO_LOCK"] != nil
        #else
        let skip = false
        #endif
        let can = available ?? LAContext().canEvaluatePolicy(.deviceOwnerAuthentication, error: nil)
        self.available = can && !skip
        locked = can && !skip
    }

    /// Seconds away before the app locks again: 0, 60 or 300.
    var after: Int {
        get { defaults.object(forKey: Self.afterKey) as? Int ?? 0 }
        set { defaults.set(newValue, forKey: Self.afterKey) }
    }

    func wentAway(at now: Date = Date()) { if !locked { left = now } }
    func cameBack(at now: Date = Date()) {
        guard available, let left else { return }
        if now.timeIntervalSince(left) >= Double(after) { locked = true }
        self.left = nil
    }

    func unlock() async {
        guard locked, !busy else { return }
        busy = true; problem = nil
        defer { busy = false }
        let ctx = LAContext()
        ctx.localizedCancelTitle = "Not now"
        do {
            if try await ctx.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: "Unlock Basic Bodice Block") { locked = false }
        } catch {
            problem = (error as? LAError)?.code == .userCancel ? nil : "Not unlocked: \(error.localizedDescription)"
        }
    }
}

/// The lock screen, with the app's logo and name.
struct LockView: View {
    @Environment(AppLock.self) private var lock
    var body: some View {
        VStack(spacing: 18) {
            Spacer()
            Image("Logo").resizable().scaledToFit().frame(width: 96, height: 96).accessibilityHidden(true)
            Text("Basic Bodice Block").font(.title.bold())
            Text("Locked").foregroundStyle(.secondary)
            Button { Task { await lock.unlock() } } label: { Label("Unlock", systemImage: "faceid").frame(minWidth: 180) }
                .buttonStyle(.borderedProminent).controlSize(.large).disabled(lock.busy).accessibilityIdentifier("app-unlock")
            if let p = lock.problem { Text(p).font(.footnote).foregroundStyle(.red).multilineTextAlignment(.center) }
            Spacer()
        }
        .padding()
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Color(.systemBackground))
        .task { await lock.unlock() }
    }
}

/// The app behind its lock: only the lock view while locked, a cover while inactive.
struct LockGate<Content: View>: View {
    @Environment(AppLock.self) private var lock
    @Environment(\.scenePhase) private var phase
    @ViewBuilder let content: () -> Content
    var body: some View {
        ZStack {
            if lock.locked { LockView() } else { content() }
            if phase != .active && !lock.locked {
                Color(.systemBackground).ignoresSafeArea()
                    .overlay { Image("Logo").resizable().scaledToFit().frame(width: 96, height: 96) }
                    .accessibilityHidden(true)
            }
        }
        .onChange(of: phase) { _, p in
            if p == .background { lock.wentAway() }
            if p == .active { lock.cameBack() }
        }
    }
}
