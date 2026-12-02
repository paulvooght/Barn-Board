import Icon from './Icon';
import SentCycleButton from './SentCycleButton';
import VideoBadge from './VideoBadge';

export default function RouteCard({ route, sent, flashed, attempted, myReaction, likeCount, bangerCount, communityGrade, videoState, onView, onReact, onToggleSent, missingHoldCount, onRemoveFromPlaylist }) {
  const hasAngleGrades = (route.angleGrades || []).length > 0;
  const hasMissing = (missingHoldCount || 0) > 0;

  // Derive 4-state status for the cycle button + card emphasis
  const cardState = flashed ? 'flash' : sent ? 'sent' : attempted ? 'tried' : 'empty';

  // Border / shadow priority: missing (hot pink) > flash (yellow) > sent (cyan) > default.
  // Tried is intentionally NOT highlighted on the card — the box alone signals it.
  const isEmphasised = cardState === 'flash' || cardState === 'sent';
  const borderColor =
    hasMissing            ? '#FF1493'
    : cardState === 'flash' ? '#FFCB47'
    : cardState === 'sent'  ? '#22d3ee'
    : 'var(--border)';
  const borderWidth = hasMissing || isEmphasised ? '2px' : '1px';
  const restingShadow =
    hasMissing             ? '0 2px 8px rgba(255,20,147,0.12)'
    : cardState === 'flash' ? '0 2px 8px rgba(255,203,71,0.2)'
    : cardState === 'sent'  ? '0 2px 8px rgba(34,211,238,0.15)'
    : '0 2px 6px rgba(26,10,0,0.06)';

  return (
    <div
      onClick={onView}
      style={{
        background: 'var(--bg-card)',
        border: `${borderWidth} solid ${borderColor}`,
        borderRadius: '12px',
        padding: '12px 14px',
        cursor: 'pointer',
        transition: 'border-color 0.15s, box-shadow 0.15s',
        marginBottom: '8px',
        boxShadow: restingShadow,
        display: 'flex',
        gap: '12px',
        position: 'relative',
      }}
      onMouseEnter={e => { if (!hasMissing) { e.currentTarget.style.borderColor = 'rgba(0,71,255,0.4)'; e.currentTarget.style.boxShadow = '0 4px 12px rgba(0,71,255,0.12)'; } }}
      onMouseLeave={e => { e.currentTarget.style.borderColor = borderColor; e.currentTarget.style.boxShadow = restingShadow; }}
    >
      {/* ── LEFT: Grade pill + angle + Name ── */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', marginBottom: '2px' }}>
          <div style={{ flexShrink: 0, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
            <span style={{
              background: 'var(--yellow)', color: 'var(--text-primary)',
              padding: '5px 14px', borderRadius: '10px',
              fontSize: '15px', fontWeight: 800, fontFamily: 'var(--font-heading)',
              lineHeight: 1.1,
            }}>
              {route.grade}
            </span>
            {communityGrade && communityGrade !== route.grade && (
              <span style={{
                fontSize: '10px', fontWeight: 700, color: 'var(--text-muted)',
                marginTop: '2px',
              }}>
                {communityGrade}
              </span>
            )}
            {route.angle && (
              <span style={{
                fontSize: '10px', fontWeight: 700, fontFamily: 'var(--font-heading)',
                color: 'var(--accent)', marginTop: '3px',
              }}>
                {route.angle}°
              </span>
            )}
          </div>
          <div style={{ minWidth: 0, display: 'flex', alignItems: 'flex-start', gap: '5px', paddingTop: '3px' }}>
            {/* Tapping the name opens the route like the rest of the card;
                long names wrap to two lines instead of needing a tap to expand. */}
            <span
              style={{
                fontWeight: 700, color: 'var(--text-primary)', fontSize: '16px',
                lineHeight: 1.2, wordBreak: 'break-word',
                display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical',
                overflow: 'hidden',
              }}
            >
              {route.name}
            </span>
            {/* videoState: 'private' | 'public' | null (private wins when a route has both) */}
            {videoState && <span style={{ marginTop: '-1px', display: 'inline-flex', flexShrink: 0 }}><VideoBadge state={videoState} /></span>}
          </div>
        </div>
      </div>

      {/* ── RIGHT: Icons, reactions, sent ── */}
      <div style={{
        display: 'flex', flexDirection: 'column', alignItems: 'flex-end',
        justifyContent: 'space-between', flexShrink: 0, gap: '6px',
      }}>
        {/* Top-right: indicators + sent */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          {hasMissing && (
            <span
              title={`${missingHoldCount} hold${missingHoldCount > 1 ? 's' : ''} no longer on the board`}
              style={{
                fontSize: '10px', fontWeight: 800,
                background: 'rgba(255,20,147,0.12)', color: '#FF1493',
                padding: '2px 6px', borderRadius: '6px',
                fontFamily: 'var(--font-heading)',
                border: '1px solid rgba(255,20,147,0.3)',
              }}
            >
              ⚠ {missingHoldCount}
            </span>
          )}
          {hasAngleGrades && (
            <span
              title={`${route.angleGrades.length} angle grade${route.angleGrades.length > 1 ? 's' : ''}`}
              style={{
                fontSize: '9px', fontWeight: 800,
                background: 'rgba(0,71,255,0.1)', color: 'var(--accent)',
                padding: '1px 5px', borderRadius: '6px',
                fontFamily: 'var(--font-heading)',
              }}
            >
              +{route.angleGrades.length}
            </span>
          )}
          {onRemoveFromPlaylist && (
            <button
              onClick={(e) => { e.stopPropagation(); onRemoveFromPlaylist(); }}
              title="Remove from playlist"
              style={{
                width: '24px', height: '24px', borderRadius: '6px', flexShrink: 0,
                border: '1.5px solid rgba(26,10,0,0.15)', background: 'rgba(26,10,0,0.06)',
                color: 'var(--text-muted)', fontSize: '13px', fontWeight: 700, lineHeight: 1,
                cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}
            >
              ✕
            </button>
          )}
          {/* 4-state cycle: empty → tried → sent → flash → empty */}
          <span onClick={(e) => e.stopPropagation()} style={{ display: 'inline-flex' }}>
            <SentCycleButton state={cardState} onClick={onToggleSent} labelPosition="left" />
          </span>
        </div>

        {/* Bottom-right: Like (thumb) and Banger (fire), each with its community count */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '2px' }}>
          {[
            { which: 'like', icon: 'thumbUp', label: 'Like', on: (myReaction || 0) >= 1, onColor: '#0047FF', count: likeCount },
            { which: 'banger', icon: 'fire', label: 'Banger', on: (myReaction || 0) === 2, onColor: '#FF5A1F', count: bangerCount },
          ].map(({ which, icon, label, on, onColor, count }) => (
            <button
              key={which}
              onClick={(e) => { e.stopPropagation(); onReact(which); }}
              title={label}
              aria-label={label}
              aria-pressed={on}
              style={{
                background: 'none', border: 'none', padding: '10px 4px', margin: '-10px 0',
                cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '2px',
                color: on ? onColor : 'rgba(26,10,0,0.25)',
                transition: 'color 0.1s, transform 0.1s',
              }}
              onMouseEnter={e => { e.currentTarget.style.transform = 'scale(1.15)'; }}
              onMouseLeave={e => { e.currentTarget.style.transform = 'scale(1)'; }}
            >
              <Icon name={icon} size={17} />
              {count > 0 && (
                <span style={{ fontSize: '10px', fontWeight: 600, lineHeight: 1, color: on ? onColor : 'rgba(26,10,0,0.4)' }}>
                  {count}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
