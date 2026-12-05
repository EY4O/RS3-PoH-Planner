import { FLOOR_NAMES } from '../data/rooms'
import type { Footprint } from '../data/sizes'
import { wikiImage, wikiUrl, type Furniture } from '../data/wiki'
import { pieceSize } from '../lib/pieces'
import { formatGp, pieceCost, roomName, type Piece, type PlacedRoom } from '../lib/plan'

interface Props {
  piece: Piece
  room: PlacedRoom | null
  furniture: Furniture | undefined
  footprint: Footprint
  prices: Record<string, number>
  level: number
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
  custom: 'Your size. It is used for each piece with this name.',
}

export default function PiecePanel({ piece, room, furniture, footprint, prices, level, sameCount, onRotate, onDelete, onDuplicate, onSelectRoom, onSetSize }: Props) {
  const { w, h } = pieceSize(footprint, piece.rot)
  const cost = furniture ? pieceCost(furniture, prices) : null
  const clamp = (v: number) => Math.max(1, Math.min(16, v || 1))
  return (
    <div className="inspector-body">
      <div className="insp-head row">
        <img className="piece-img" src={wikiImage(piece.name)} alt="" onError={(e) => (e.currentTarget.style.visibility = 'hidden')} />
        <div className="grow">
          <a className="piece-title" href={wikiUrl(piece.name)} target="_blank" rel="noreferrer">
            {piece.name} ↗
          </a>
          <div className="muted small">
            {furniture ? `${furniture.category}${furniture.subcategory ? ` › ${furniture.subcategory}` : ''}` : 'Not in the wiki data'}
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
      <div className="facts">
        <div>
          <span>Cost</span>
          <b>{cost ? `${formatGp(cost.gp)}${cost.complete ? '' : '+'} gp` : '?'}</b>
        </div>
        <div>
          <span>Level</span>
          <b className={(furniture?.level ?? 0) > level ? 'bad-text' : ''}>{furniture?.level ?? '?'}</b>
        </div>
        <div>
          <span>XP</span>
          <b>{furniture?.xp ? formatGp(furniture.xp) : '?'}</b>
        </div>
      </div>
      <div className="btn-row">
        <button onClick={onRotate} title="Turn (R)">
          ⟳ Turn
        </button>
        <button onClick={onDuplicate} title="Duplicate (Ctrl+D)">
          ⧉ Duplicate
        </button>
        <button className="danger" onClick={onDelete} title="Delete (Del)">
          🗑 Delete
        </button>
      </div>
      {furniture && furniture.materials.length > 0 && (
        <>
          <h3>Materials for one</h3>
          <ul className="mat-list">
            {furniture.materials.map((m) => (
              <li key={m.name}>
                <span>
                  {formatGp(m.qty)}× {m.name}
                </span>
                <span className="gp">{m.name === 'Coins' ? formatGp(m.qty) : m.name in prices ? formatGp(prices[m.name] * m.qty) : 'no GE price'}</span>
              </li>
            ))}
          </ul>
          {furniture.plans && <p className="hint">Needs plans: {furniture.plans}</p>}
        </>
      )}
      <h3>Size on the plot</h3>
      <div className="row">
        <label className="check small">
          Width
          <input type="number" min={1} max={16} value={footprint.w} onChange={(e) => onSetSize([clamp(Number(e.target.value)), footprint.h])} />
        </label>
        <label className="check small">
          Depth
          <input type="number" min={1} max={16} value={footprint.h} onChange={(e) => onSetSize([footprint.w, clamp(Number(e.target.value))])} />
        </label>
        {footprint.source === 'custom' && (
          <button className="link small" onClick={() => onSetSize(null)}>
            Reset
          </button>
        )}
      </div>
      <p className="hint">
        Now {w}×{h} tiles at {piece.rot}°. {SOURCE_TEXT[footprint.source]}
      </p>
      {footprint.overlay && <p className="hint">Floor cover: other furniture can go on top of it.</p>}
      {footprint.wall && <p className="hint">Wall item: put it against a wall. It does not block floor furniture.</p>}
      {sameCount > 1 && <p className="hint">{sameCount} pieces of this kind are in the plan.</p>}
    </div>
  )
}
