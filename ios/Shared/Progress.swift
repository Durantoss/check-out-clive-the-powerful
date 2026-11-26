import Foundation
import ActivityKit

struct ProgressCounts: Codable, Hashable {
    var tasks = 0
    var awards = 0
    var reminders = 0

    static let suite = "group.com.durantoss.clive"
    static func read() -> Self {
        guard let data = UserDefaults(suiteName: suite)?.data(forKey: "progress"),
              let value = try? JSONDecoder().decode(Self.self, from: data) else { return Self() }
        return value
    }
    func save() {
        UserDefaults(suiteName: Self.suite)?.set(try? JSONEncoder().encode(self), forKey: "progress")
    }
}

struct CommandSession: ActivityAttributes {
    typealias ContentState = ProgressCounts
    var started: Date
}
