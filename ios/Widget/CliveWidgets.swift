import WidgetKit
import SwiftUI
import ActivityKit

struct Entry: TimelineEntry {
    var date: Date
    var counts: ProgressCounts
}
struct Provider: TimelineProvider {
    func placeholder(in context: Context) -> Entry { Entry(date: Date(), counts: ProgressCounts()) }
    func getSnapshot(in context: Context, completion: @escaping (Entry) -> Void) {
        completion(Entry(date: Date(), counts: .read()))
    }
    func getTimeline(in context: Context, completion: @escaping (Timeline<Entry>) -> Void) {
        completion(Timeline(entries: [Entry(date: Date(), counts: .read())], policy: .never))
    }
}
struct DashboardWidget: Widget {
    let kind = "CliveProgress"
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: Provider()) { entry in
            WidgetFace(counts: entry.counts)
                .containerBackground(.black, for: .widget)
                .widgetURL(URL(string: "clivecommand://open?screen=Daily%20briefing"))
        }
        .configurationDisplayName("Clive Command Center")
        .description("Open the briefing and see your latest progress.")
        .supportedFamilies([.systemSmall,.systemMedium,.accessoryRectangular,.accessoryInline])
    }
}
struct WidgetFace: View {
    @Environment(\.widgetFamily) var family
    let counts: ProgressCounts
    var body: some View {
        if family == .accessoryInline { Text("Clive · \(counts.tasks) tasks") }
        else {
            HStack {
                if family == .systemMedium { Image("CliveFace").resizable().scaledToFit() }
                VStack(alignment: .leading) {
                    Text("CLIVE").font(.headline).foregroundStyle(.cyan)
                    Text("\(counts.tasks) open tasks")
                    Text("\(counts.reminders) reminders")
                    if family != .accessoryRectangular { Text("\(counts.awards) awards") }
                }.font(.caption)
            }
        }
    }
}
struct LiveCommand: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: CommandSession.self) { context in
            Label("Clive · \(context.state.tasks) tasks · \(context.state.reminders) reminders", systemImage: "waveform").padding()
        } dynamicIsland: { context in
            DynamicIsland {
                DynamicIslandExpandedRegion(.leading) { Text("CLIVE") }
                DynamicIslandExpandedRegion(.trailing) { Text("\(context.state.awards) awards") }
                DynamicIslandExpandedRegion(.bottom) { Text("\(context.state.tasks) tasks · \(context.state.reminders) reminders") }
            } compactLeading: { Image(systemName: "waveform") }
              compactTrailing: { Text("\(context.state.tasks)") }
              minimal: { Image(systemName: "waveform") }
              .widgetURL(URL(string: "clivecommand://open?screen=Tasks"))
        }
    }
}
@main struct CliveWidgets: WidgetBundle {
    var body: some Widget { DashboardWidget(); LiveCommand() }
}
