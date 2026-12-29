// T-01 foundation scaffold shell. Widget modules (clock T-03, alarms T-04,
// pomodoro T-05, weather T-06, AI companion T-07, bento assembly T-08) mount
// here as they land. Deliberately no timers and no placeholder ticking clock
// (AGENTS §4.5 forbids setInterval-driven clock scaffolds shipping deployable).
export function App() {
  return (
    <div className="app-shell">
      <header className="app-header">
        <h1>Personalized Accountability Partner</h1>
      </header>
      <main>
        <p className="app-status">Foundation scaffold ready — widgets arrive with T-03…T-08.</p>
      </main>
    </div>
  );
}
