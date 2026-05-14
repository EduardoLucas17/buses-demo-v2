import { useState, useEffect } from 'react';
import { ChevronLeft, X } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

const MONTH_NAMES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre',
  'Octubre', 'Noviembre', 'Diciembre',
];
const DAY_NAMES = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

const TODAY_START = new Date(2026, 3, 13);
TODAY_START.setHours(0, 0, 0, 0);

function startOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

type CalendarModalProps = {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (day: number, monthIndex: number) => void;
  title?: string;
  /** No permitir días anteriores a esta fecha (p. ej. vuelta ≥ ida). */
  minDate?: Date | null;
  /** Al abrir, centrar el calendario en este mes (p. ej. fecha de ida). */
  initialViewDate?: Date | null;
};

export function CalendarModal({
  isOpen,
  onClose,
  onSelect,
  title = 'Seleccionar fecha',
  minDate,
  initialViewDate,
}: CalendarModalProps) {
  const [currentYear, setCurrentYear] = useState(2026);
  const [currentMonth, setCurrentMonth] = useState(3);

  useEffect(() => {
    if (!isOpen) return;
    if (initialViewDate) {
      setCurrentYear(initialViewDate.getFullYear());
      setCurrentMonth(initialViewDate.getMonth());
    }
  }, [isOpen, initialViewDate]);

  const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
  const firstDayOfMonth = new Date(currentYear, currentMonth, 1).getDay();

  const days: (number | null)[] = [];
  for (let i = 0; i < firstDayOfMonth; i++) {
    days.push(null);
  }
  for (let i = 1; i <= daysInMonth; i++) {
    days.push(i);
  }

  const prevMonth = () => {
    if (currentMonth === 0) {
      setCurrentMonth(11);
      setCurrentYear(currentYear - 1);
    } else {
      setCurrentMonth(currentMonth - 1);
    }
  };

  const nextMonth = () => {
    if (currentMonth === 11) {
      setCurrentMonth(0);
      setCurrentYear(currentYear + 1);
    } else {
      setCurrentMonth(currentMonth + 1);
    }
  };

  const handleDayClick = (day: number) => {
    onSelect(day, currentMonth);
    onClose();
  };

  const isDayDisabled = (day: number) => {
    const candidate = startOfDay(new Date(currentYear, currentMonth, day));
    if (candidate < TODAY_START) return true;
    if (minDate) {
      const min = startOfDay(minDate);
      if (candidate < min) return true;
    }
    return false;
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-modal-backdrop flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
          onClick={onClose}
        >
          <motion.div
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.9, opacity: 0 }}
            className="w-full max-w-[min(500px,calc(100vw-2rem))] rounded-xl border-2 border-outline-variant/20 bg-white p-6 sm:rounded-full sm:p-10"
            onClick={e => e.stopPropagation()}
          >
            <div className="mb-6 flex items-center justify-between sm:mb-8">
              <h3 className="font-headline text-2xl font-bold text-primary sm:text-3xl">{title}</h3>
              <button
                type="button"
                onClick={onClose}
                className="flex h-12 w-12 items-center justify-center rounded-full bg-surface-container transition-colors hover:bg-surface-container-highest"
              >
                <X size={24} className="text-outline" />
              </button>
            </div>

            <div className="mb-6 flex items-center justify-between">
              <button
                type="button"
                onClick={prevMonth}
                className="flex h-12 w-12 items-center justify-center rounded-full bg-surface-container transition-colors hover:bg-surface-container-highest"
              >
                <ChevronLeft size={28} className="text-primary" />
              </button>
              <h4 className="text-xl font-bold text-primary sm:text-2xl">
                {MONTH_NAMES[currentMonth]} {currentYear}
              </h4>
              <button
                type="button"
                onClick={nextMonth}
                className="flex h-12 w-12 items-center justify-center rounded-full bg-surface-container transition-colors hover:bg-surface-container-highest"
              >
                <ChevronLeft size={28} className="rotate-180 text-primary" />
              </button>
            </div>

            <div className="mb-4 grid grid-cols-7 gap-2">
              {DAY_NAMES.map(d => (
                <div key={d} className="text-center text-xs font-bold text-outline sm:text-sm">
                  {d}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-2">
              {days.map((day, index) => {
                if (day === null) {
                  return <div key={`e-${index}`} />;
                }
                const disabled = isDayDisabled(day);
                return (
                  <button
                    key={index}
                    type="button"
                    disabled={disabled}
                    onClick={() => handleDayClick(day)}
                    className={`flex h-12 w-12 items-center justify-center rounded-full text-lg font-bold transition-all sm:h-14 sm:w-14 sm:text-xl ${
                      disabled
                        ? 'cursor-not-allowed text-outline/30'
                        : 'text-primary hover:bg-secondary-fixed'
                    }`}
                  >
                    {day}
                  </button>
                );
              })}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
