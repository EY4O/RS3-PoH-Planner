import type { Footprint } from '../data/sizes'
import { wikiImage, wikiUrl, type Furniture } from '../data/wiki'
import { pieceSize } from '../lib/pieces'
import { FLOOR_NAMES } from '../data/rooms'
import { formatGp, pieceCost, roomName, type Piece, type PlacedRoom } from '../lib/plan'

interface Props {
  piece: Piece
  room: PlacedRoom | null
  furniture: Furniture | undefined
  footprint: Footprint
  prices: Record<string, number>
  sameCount: number
  onRotate: () => void
  onDelete: () => void
  onDuplicate: () => void
  onSelectRoom: () => void
  onSetSize: (size: [number, number] | null) => void
}

const SOURCE_TEXT: Record<Footprint['source'], string> = {
  estimate: 'Estimated from the furniture type. Change it if you know the real size.',
  exact: 'From game data.',
  custom: 'Your size (used for every piece with this name).',
}

export default function PiecePanel({ piece, room, furniture, footprint, prices, sameCount, onRotate, onDelete, onDuplicate, onSelectRoom, onSetSize }: Props) {
  const { w, h } = pieceSize(footprint, piece.rot)
  const cost = furniture ? pieceCost(furniture, prices) : null
  const setW = (v: number) => onSetSize([Math.max(1, Math.min(16, v || 1)), footprint.h])
  const setH = (v: number) => onSetSize([footprint.w, Math.max(1, Math.min(16, v || 1))])

  return (
    <div className="panel piece-panel">
      <div className="row">
        <img className="piece-img" src={wikiImage(piece.name)} alt="" onError={(e) => (e.currentTarget.style.visibility = 'hidden')} />
        <div className="grow">
          <a className="piece-title" href={wikiUrl(piece.name)} target="_blank" rel="noreferrer">
            {piece.name}
          </a>
          <div className="muted small">
            {furniture ? `${furniture.category}${furniture.subcategory ? ` › ${furniture.subcategory}` : ''} · lvl ${furniture.level ?? '?'}` : 'Not in the wiki data'}
          </div>
          <div className="small">
            {room ? (
              <>
                In{' '}
                <button className="link" onClick={onSelectRoom}>
                  {roomName(room)}
                </button>{' '}
                · {FLOOR_NAMES[room.floor]}
              </>
            ) : (
              <span className="muted">Outdoors · {FLOOR_NAMES[piece.floor]}</span>
            )}
          </div>
        </div>
      </div>

      <div className="room-facts">
        <span>
          Tile {piece.x}, {piece.y}
        </span>
        <span>
          Rotation {piece.rot}°
        </span>
        <span>
          Takes {w}×{h} tiles
        </span>
        {cost && (
          <span>
            Cost <b>{formatGp(cost.gp)}</b> gp{cost.complete ? '' : '+'}
          </span>
        )}
        {sameCount > 1 && <span>{sameCount} in the plan</span>}
      </div>
      {footprint.overlay && <p className="small muted">Floor cover: other furniture can go on top of it.</p>}
      {footprint.wall && <p className="small muted">Wall item: put it against a wall. It does not block floor furniture.</p>}

      <div className="row wrap">
        <button onClick={onRotate} title="Rotate (R)">
          ⟳ Rotate
        </button>
        <button onClick={onDuplicate}>Duplicate</button>
        <button className="danger" onClick={onDelete} title="Delete (Del)">
          Delete
        </button>
      </div>

      <h3>Size</h3>
      <div className="row">
        <label className="check small">
          Width
          <input type="number" min={1} max={16} value={footprint.w} onChange={(e) => setW(Number(e.target.value))} />
        </label>
        <label className="check small">
          Depth
          <input type="number" min={1} max={16} value={footprint.h} onChange={(e) => setH(Number(e.target.value))} />
        </label>
        {footprint.source === 'custom' && (
          <button className="link small" onClick={() => onSetSize(null)}>
            Reset
          </button>
        )}
      </div>
      <p className="muted small">{SOURCE_TEXT[footprint.source]}</p>
      <p className="muted small">Arrow keys move the piece. R rotates. Delete removes it.</p>
    </div>
  )
}
