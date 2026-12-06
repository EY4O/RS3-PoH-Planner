import { Component, type ReactNode } from 'react'
import { LIBRARY_KEY, addPlan, loadLibrary, saveLibrary } from '../lib/library'
import { starterPlan } from '../lib/plan'

/**
 * If the planner cannot show a plan (for example a damaged plan from a file or a link),
 * show a way out and do not leave an empty page.
 */
export default class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  private download = () => {
    const blob = new Blob([localStorage.getItem(LIBRARY_KEY) ?? '{}'], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = 'house-planner-plans-backup.json'
    a.click()
    URL.revokeObjectURL(a.href)
  }

  private fresh = () => {
    // Your plans stay in the library. A new plan becomes the open plan.
    saveLibrary(addPlan(loadLibrary(), starterPlan()).lib)
    location.reload()
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="crash" role="alert">
        <h1>The planner could not show this plan</h1>
        <p>Your saved plans are still in this browser. You can make a backup file first.</p>
        <div className="btn-row">
          <button onClick={() => location.reload()}>Try again</button>
          <button onClick={this.fresh}>Open a new plan</button>
          <button onClick={this.download}>Download a backup of my plans</button>
        </div>
        <p className="hint">Error: {this.state.error.message}</p>
      </div>
    )
  }
}
