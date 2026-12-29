import { useRef } from 'react'
import { useModal } from './useModal'

const KEYS: [string, string][] = [
  ['Click', 'Select a room or a piece'],
  ['Shift / Ctrl + click', 'Add to or remove from the selection'],
  ['Shift + drag on the ground', 'Select with a box'],
  ['Drag on the ground', 'Move the view'],
  ['Wheel / pinch', 'Zoom to the pointer'],
  ['Middle-drag or Space + drag', 'Move the view (also over rooms)'],
  ['Wheel, with an item in the hand', 'Turn the item (Alt + wheel zooms). You can turn this off in the settings'],
  ['Shift + click, with an item in the hand', 'Place it and keep it in the hand'],
  ['Click a free doorway', 'Add a room there, or make it a window or a wall'],
  ['R', 'Turn the selection, or the item you place'],
  ['Arrow keys', 'Move the selection 1 tile'],
  ['Delete', 'Delete the selection'],
  ['Ctrl + D', 'Duplicate the selection'],
  ['E', 'Copy the item under the pointer'],
  ['Ctrl + Z / Ctrl + Y', 'Undo / redo'],
  ['Ctrl + A', 'Select all on this floor'],
  ['Page Up / Page Down', 'Go up or down a floor'],
  ['F', 'Show the whole house'],
  ['/', 'Search the furniture'],
  ['B', 'Show the list of rooms'],
  ['C', 'Show or hide the cost panel'],
  ['3', 'Switch between the 2D plan and the 3D view'],
  ['W A S D, E, Q', 'In the 3D walk: walk, go up the stairs, go down the stairs. Drag to look'],
  ['Esc', 'Stop placing, stop a drag, or clear the selection'],
  ['Right-click', 'Menu for a room, a piece or a doorway mark'],
  ['?', 'Show this help'],
]

export default function HelpOverlay({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  useModal(ref)
  return (
    <div className="modal-bg" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label="Help" tabIndex={-1} ref={ref}>
        <div className="row space">
          <h2>How to use the planner</h2>
          <button onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>
        <ol className="steps">
          <li>Set your Construction level at the top. The counters show your room and furniture limits.</li>
          <li>Click a red doorway on the plot and pick a room, or pick a room on the left and click the plot. Rooms that touch must have their doorways lined up.</li>
          <li>Select a room and click “+ Add”, or pick furniture on the left. Then click the plot, or drag the item to it.</li>
          <li>Open the cost panel at the bottom to see all materials, GE costs and the total gold. Tick the items you already have. Its Furniture tab takes the furniture that you have built off the list.</li>
        </ol>
        <table className="table keys">
          <tbody>
            {KEYS.map(([k, v]) => (
              <tr key={k}>
                <td>
                  <kbd>{k}</kbd>
                </td>
                <td>{v}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="hint">
          The plot is 48×48 tiles. Separate rooms must be 2 or more tiles apart. Stairs double the room cost and
          make the same room on the floor above. If the size of a piece is not correct, change it in the panel of the piece.
        </p>
      </div>
    </div>
  )
}
