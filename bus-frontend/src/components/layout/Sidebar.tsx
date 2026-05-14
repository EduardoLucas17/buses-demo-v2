import { Search, Bus, Armchair, UserCheck, CreditCard, HelpCircle } from 'lucide-react';

const steps = [
  { id: 1, label: 'Búsqueda', icon: Search },
  { id: 2, label: 'Bus', icon: Bus },
  { id: 3, label: 'Asientos', icon: Armchair },
  { id: 4, label: 'Datos', icon: UserCheck },
  { id: 5, label: 'Pago', icon: CreditCard },
];

export default function Sidebar({ currentStep }: { currentStep: number }) {
  return (
    <nav className="fixed left-0 top-0 h-full w-39 flex flex-col justify-center py-20 z-40 bg-surface-container-low">
      <div className="px-6 mb-12">
        <p className="text-outline text-xs uppercase tracking-widest font-bold">Ruta de Viaje</p>
        <h2 className="font-headline font-semibold text-2xl text-secondary leading-tight">Progreso</h2>
      </div>
      <div className="space-y-2">
        {steps.map((step) => {
          const Icon = step.icon;
          const isActive = step.id === currentStep;
          const isCompleted = step.id < currentStep;

          return (
            <div
              key={step.id}
              className={`py-8 flex flex-col items-center gap-4 transition-all ${
                isActive
                  ? 'bg-primary text-white rounded-r-3xl w-full ring-2 ring-inset ring-white/25'
                  : isCompleted ? 'text-secondary' : 'text-outline'
              }`}
            >
              <Icon size={32} fill={isActive || isCompleted ? 'currentColor' : 'none'} />
              <span className="font-headline font-semibold text-sm">{step.label}</span>
            </div>
          );
        })}
      </div>
      <button className="mt-auto mx-auto mb-8 text-secondary font-bold flex items-center gap-2 hover:scale-105 transition-transform">
        <HelpCircle size={24} /> Ayuda
      </button>
    </nav>
  );
}