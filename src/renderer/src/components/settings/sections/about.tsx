export function AboutSection(): React.JSX.Element {
  return (
    <>
      <h3 className="set-group">Orrery</h3>
      <div className="about-hero">
        <div className="about-hero__badge">v0.1.0</div>
        <p className="set-note" style={{ margin: 0 }}>
          A markdown editor and knowledge base, with a code editor, git and a terminal.
        </p>
      </div>
      <p className="set-note">Your notes stay as files in your own folder. MIT licence.</p>
    </>
  )
}
