type Props = {
  roundTrip: boolean;
  onSetRoundTrip: (value: boolean) => void;
};

/** Sin flash de borde por voz: el toggle no debe competir con paradas/fechas. */
export function SearchRoundTripBlock({ roundTrip, onSetRoundTrip }: Props) {
  return (
    <div className="rounded-lg border-2 border-outline-variant/10 bg-white p-5 sm:rounded-xl sm:p-6">
      <p className="mb-4 text-xs font-bold uppercase tracking-widest text-outline">Tipo de viaje</p>
      <div className="flex rounded-2xl bg-surface-container p-1.5">
        <button
          type="button"
          onClick={() => onSetRoundTrip(false)}
          className={`flex-1 rounded-xl py-4 font-headline text-base font-bold transition-all sm:text-lg ${
            !roundTrip ? 'bg-white text-primary ring-1 ring-outline-variant/20' : 'text-on-surface-variant'
          }`}
        >
          Solo ida
        </button>
        <button
          type="button"
          onClick={() => onSetRoundTrip(true)}
          className={`flex-1 rounded-xl py-4 font-headline text-base font-bold transition-all sm:text-lg ${
            roundTrip ? 'bg-white text-primary ring-1 ring-outline-variant/20' : 'text-on-surface-variant'
          }`}
        >
          Ida y vuelta
        </button>
      </div>
    </div>
  );
}
