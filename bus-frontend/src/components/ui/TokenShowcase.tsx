import { tokens } from '../../design-system/tokens';

export function TokenShowcase() {
  return (
    <div className="p-8 space-y-12">
      <section>
        <h2 className="text-2xl font-bold mb-6" style={{ fontFamily: tokens.typography.fontHeadline }}>
          Colors
        </h2>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {Object.entries(tokens.colors).map(([name, value]) => (
            <div key={name} className="space-y-2">
              <div
                className="h-16 rounded-lg border border-outline-variant"
                style={{ backgroundColor: value }}
              />
              <div className="text-sm">
                <p className="font-medium">{name}</p>
                <p className="text-on-surface-variant font-mono text-xs">{value}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2 className="text-2xl font-bold mb-6" style={{ fontFamily: tokens.typography.fontHeadline }}>
          Typography
        </h2>
        <div className="space-y-6">
          <div>
            <h3 className="text-lg font-semibold mb-3">Font Families</h3>
            <div className="flex gap-8">
              <div>
                <p className="text-sm text-on-surface-variant mb-1">Sans (Inter)</p>
                <p style={{ fontFamily: tokens.typography.fontSans }} className="text-lg">
                  The quick brown fox
                </p>
              </div>
              <div>
                <p className="text-sm text-on-surface-variant mb-1">Headline (Poppins)</p>
                <p style={{ fontFamily: tokens.typography.fontHeadline }} className="text-lg">
                  The quick brown fox
                </p>
              </div>
            </div>
          </div>

          <div>
            <h3 className="text-lg font-semibold mb-3">Font Sizes</h3>
            <div className="space-y-2">
              {Object.entries(tokens.typography.sizes).map(([name, size]) => (
                <div key={name} className="flex items-baseline gap-4">
                  <span className="text-sm text-on-surface-variant w-12">{name}</span>
                  <span style={{ fontSize: size }}>The quick brown fox jumps</span>
                </div>
              ))}
            </div>
          </div>

          <div>
            <h3 className="text-lg font-semibold mb-3">Font Weights</h3>
            <div className="space-y-2">
              {Object.entries(tokens.typography.weights).map(([name, weight]) => (
                <div key={name} className="flex items-baseline gap-4">
                  <span className="text-sm text-on-surface-variant w-20">{name}</span>
                  <span style={{ fontWeight: weight, fontSize: tokens.typography.sizes.lg }}>
                    The quick brown fox jumps
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section>
        <h2 className="text-2xl font-bold mb-6" style={{ fontFamily: tokens.typography.fontHeadline }}>
          Spacing
        </h2>
        <div className="space-y-3">
          {Object.entries(tokens.spacing).map(([name, value]) => (
            <div key={name} className="flex items-center gap-4">
              <span className="text-sm text-on-surface-variant w-8">{name}</span>
              <div
                className="h-4 bg-secondary"
                style={{ width: value }}
              />
              <span className="text-xs font-mono text-on-surface-variant">{value}</span>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2 className="text-2xl font-bold mb-6" style={{ fontFamily: tokens.typography.fontHeadline }}>
          Border Radius
        </h2>
        <div className="flex flex-wrap gap-6">
          {Object.entries(tokens.radius).map(([name, value]) => (
            <div key={name} className="text-center">
              <div
                className="w-16 h-16 bg-secondary mb-2"
                style={{ borderRadius: value }}
              />
              <p className="text-xs text-on-surface-variant">{name}</p>
              <p className="text-xs font-mono text-on-surface-variant">{value}</p>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2 className="text-2xl font-bold mb-6" style={{ fontFamily: tokens.typography.fontHeadline }}>
          Elevación
        </h2>
        <p className="max-w-prose text-sm text-on-surface-variant leading-relaxed">
          No se catalogan sombras en el sistema: la jerarquía viene de{' '}
          <code className="rounded bg-surface-container px-1 py-0.5 font-mono text-xs">border</code>, contraste de
          fondo y tokens de superficie (véase <span className="font-medium text-on-surface">DESIGN.md</span>).
        </p>
      </section>
    </div>
  );
}
