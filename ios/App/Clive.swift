import SwiftUI
import WebKit
import UserNotifications
import WidgetKit
import ActivityKit

@main struct CliveApp: App {
    @State private var screen = "Dashboard"
    @State private var error: String?
    var body: some Scene {
        WindowGroup {
            VStack(spacing: 0) {
                Dashboard(screen: screen)
                HStack {
                    Button("Show Live Activity") {
                        guard ActivityAuthorizationInfo().areActivitiesEnabled else {
                            error = "Enable Live Activities for Clive in iPhone Settings."; return
                        }
                        guard Activity<CommandSession>.activities.isEmpty else { return }
                        do {
                            _ = try Activity.request(attributes: CommandSession(started: Date()), content: ActivityContent(state: ProgressCounts.read(), staleDate: nil), pushType: nil)
                        } catch let failure { error = failure.localizedDescription }
                    }
                    Spacer()
                    Button("End activity") {
                        Task { for activity in Activity<CommandSession>.activities { await activity.end(nil, dismissalPolicy: .immediate) } }
                    }
                }.font(.footnote).padding(.horizontal).padding(.vertical, 6)
            }
            .onOpenURL { url in
                guard url.scheme == "clivecommand", url.host == "open",
                      let value = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems?.first(where: { $0.name == "screen" })?.value,
                      ["Dashboard","Tasks","Daily briefing","Aura Awards"].contains(value) else { return }
                screen = value
            }
            .alert("Live Activity", isPresented: Binding(get: { error != nil }, set: { if !$0 { error = nil } })) {
                Button("OK") { error = nil }
            } message: { Text(error ?? "") }
        }
    }
}

struct Dashboard: UIViewRepresentable {
    let screen: String
    static let host = "resonant-brigadeiros-4f3481.netlify.app"
    func makeCoordinator() -> Coordinator { Coordinator() }
    func makeUIView(context: Context) -> WKWebView {
        let configuration = WKWebViewConfiguration()
        for channel in ["progress", "backup", "reminders"] { configuration.userContentController.add(context.coordinator, name: channel) }
        let view = WKWebView(frame: .zero, configuration: configuration)
        view.uiDelegate = context.coordinator
        return view
    }
    func updateUIView(_ view: WKWebView, context: Context) {
        guard context.coordinator.lastScreen != screen else { return }
        context.coordinator.lastScreen = screen
        var url = URLComponents()
        url.scheme = "https"; url.host = Self.host; url.path = "/"
        url.queryItems = [URLQueryItem(name: "screen", value: screen)]
        if let target = url.url { view.load(URLRequest(url: target)) }
    }

    final class Coordinator: NSObject, WKScriptMessageHandler, WKUIDelegate {
        var lastScreen: String?
        func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
            let origin = message.frameInfo.securityOrigin
            guard message.frameInfo.isMainFrame, origin.protocol == "https", origin.host == Dashboard.host else { return }
            if message.name == "reminders", let payload = message.body as? [String: Any],
               let times = payload["times"] as? [Double], let request = payload["request"] as? Bool {
                syncReminders(times: times, request: request)
                return
            }
            if message.name == "backup", let json = message.body as? String,
               let data = json.data(using: .utf8), let payload = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
               payload["version"] as? Int == 2, payload["data"] is String,
               let view = message.webView, let host = view.window?.rootViewController {
                let url = FileManager.default.temporaryDirectory.appendingPathComponent("clive-" + UUID().uuidString + ".json")
                do {
                    try data.write(to: url, options: .atomic)
                    let share = UIActivityViewController(activityItems: [url], applicationActivities: nil)
                    share.popoverPresentationController?.sourceView = view
                    share.completionWithItemsHandler = { _, _, _, _ in try? FileManager.default.removeItem(at: url) }
                    host.present(share, animated: true)
                } catch { present(error.localizedDescription, in: view, confirm: false) { _ in } }
                return
            }
            guard message.name == "progress", let values = message.body as? [String: Int],
                  let tasks = values["tasks"], let awards = values["awards"], let reminders = values["reminders"],
                  min(tasks, min(awards, reminders)) >= 0 else { return }
            let counts = ProgressCounts(tasks: tasks, awards: awards, reminders: reminders)
            guard counts != ProgressCounts.read() else { return }
            counts.save(); WidgetCenter.shared.reloadAllTimelines()
            Task { for activity in Activity<CommandSession>.activities { await activity.update(ActivityContent(state: counts, staleDate: nil)) } }
        }
        private var reminderTask: Task<Void, Never>?
        private func syncReminders(times: [Double], request: Bool) {
            reminderTask?.cancel()
            reminderTask = Task { @MainActor in
                let center = UNUserNotificationCenter.current()
                if request { _ = try? await center.requestAuthorization(options: [.alert, .sound]) }
                let status = await center.notificationSettings().authorizationStatus
                guard status == .authorized || status == .provisional else { return }
                let pending = await center.pendingNotificationRequests()
                guard !Task.isCancelled else { return }
                let prefix = "clive.due."
                let upcoming = Set(times.prefix(60).filter { $0.isFinite && $0 > Date().timeIntervalSince1970 * 1000 && $0 < 253402300800000 })
                let desired = Set(upcoming.map { prefix + String(Int64($0)) })
                let current = Set(pending.map(\.identifier).filter { $0.hasPrefix(prefix) })
                center.removePendingNotificationRequests(withIdentifiers: Array(current.subtracting(desired)))
                for timestamp in upcoming {
                    guard !Task.isCancelled else { return }
                    let id = prefix + String(Int64(timestamp))
                    guard !current.contains(id) else { continue }
                    let content = UNMutableNotificationContent()
                    content.title = "Clive reminder"; content.body = "A reminder is due. Open your daily briefing."
                    content.sound = .default
                    let trigger = UNTimeIntervalNotificationTrigger(timeInterval: max(1, timestamp / 1000 - Date().timeIntervalSince1970), repeats: false)
                    try? await center.add(UNNotificationRequest(identifier: id, content: content, trigger: trigger))
                }
            }
        }
        private func present(_ message: String, in view: WKWebView, confirm: Bool, completion: @escaping (Bool) -> Void) {
            guard var host = view.window?.rootViewController else { completion(false); return }
            while let top = host.presentedViewController { host = top }
            let alert = UIAlertController(title: "Clive", message: message, preferredStyle: .alert)
            if confirm { alert.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in completion(false) }) }
            alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in completion(true) })
            host.present(alert, animated: true)
        }
        func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
            present(message, in: webView, confirm: false) { _ in completionHandler() }
        }
        func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
            present(message, in: webView, confirm: true, completion: completionHandler)
        }
    }
}
