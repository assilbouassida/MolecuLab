import { Component, createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import Icon from './Icon';
import { Modal } from './ui';

type Tone = 'success' | 'error';
interface Toast { id: number; message: string; tone: Tone }
interface ConfirmOptions { title: string; message: string; action: string; danger?: boolean }

const ToastContext = createContext<(message: string, tone?: Tone) => void>(() => {});
const ConfirmContext = createContext<(options: ConfirmOptions) => Promise<boolean>>(async () => false);

export const useToast = () => useContext(ToastContext);
export const useConfirm = () => useContext(ConfirmContext);

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [question, setQuestion] = useState<ConfirmOptions | null>(null);
  const answer = useRef<(value: boolean) => void>(() => {});
  const nextId = useRef(0);

  const dismiss = (id: number) => setToasts((all) => all.filter((t) => t.id !== id));
  const toast = useCallback((message: string, tone: Tone = 'success') => {
    const id = ++nextId.current;
    setToasts((all) => [...all.slice(-3), { id, message, tone }]);
    window.setTimeout(() => dismiss(id), tone === 'error' ? 8000 : 4000);
  }, []);

  const confirm = useCallback((options: ConfirmOptions) => {
    setQuestion(options);
    return new Promise<boolean>((resolve) => { answer.current = resolve; });
  }, []);

  const settle = (value: boolean) => { answer.current(value); answer.current = () => {}; setQuestion(null); };

  return (
    <ToastContext.Provider value={toast}>
      <ConfirmContext.Provider value={confirm}>
        {children}
        <div className="no-print fixed top-4 right-4 z-50 flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2" aria-live="polite">
          {toasts.map((t) => (
            <div key={t.id} className="toast flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-3.5 text-sm shadow-lg">
              <span className={`rounded-full p-1 ${t.tone === 'success' ? 'bg-brand-100 text-brand-800' : 'bg-red-100 text-red-700'}`}>
                <Icon name={t.tone === 'success' ? 'check' : 'alert'} className="size-3.5" />
              </span>
              <p className="flex-1">{t.message}</p>
              <button type="button" aria-label="Fermer la notification" className="cursor-pointer text-slate-400 hover:text-slate-700" onClick={() => dismiss(t.id)}><Icon name="close" /></button>
            </div>
          ))}
        </div>
        {question && (
          <Modal title={question.title} onClose={() => settle(false)}>
            <p className="text-sm text-slate-600">{question.message}</p>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" className="btn-secondary" onClick={() => settle(false)}>Annuler</button>
              <button type="button" className={question.danger ? 'btn bg-red-700 text-white hover:bg-red-800' : 'btn-primary'} onClick={() => settle(true)}>{question.action}</button>
            </div>
          </Modal>
        )}
      </ConfirmContext.Provider>
    </ToastContext.Provider>
  );
}

/** A rendering fault shows a way out instead of a blank page. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="mx-auto mt-20 max-w-md rounded-xl border border-red-200 bg-white p-8 text-center">
        <p className="font-semibold text-slate-900">Impossible d'afficher cette page.</p>
        <p className="mt-2 text-sm text-slate-500">Vos données enregistrées ne sont pas touchées.</p>
        <button type="button" className="btn-primary mt-4" onClick={() => window.location.reload()}>Actualiser</button>
      </div>
    );
  }
}
