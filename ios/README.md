# Run Clive on iPhone

On a Mac with Xcode and XcodeGen installed, run `xcodegen generate` in this directory and open `Clive.xcodeproj`. Select your Apple developer team for both targets. Register the bundle IDs and shared App Group in project.yml with that team, or replace them with your registered identifiers. If the App Group changes, also change ProgressCounts.suite in Shared/Progress.swift.

Build the Clive scheme on an iPhone running iOS 17 or later. Open the app once, then add Clive Command Center from the widget gallery. The medium widget includes the portrait. Tapping a widget opens the daily briefing. Use Show Live Activity to start a session and End activity to dismiss it. On compatible phones the session appears in the Dynamic Island.

The native web view has its own local progress. Transfer existing Safari or Windows progress with an encrypted backup from Settings. Widgets read task, reminder, and award counts from the native app. Personal titles and chat text stay out of external displays.
