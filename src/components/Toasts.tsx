import { dismissToast, useUi } from './uiState';
import { say } from '../i18n';

export function Toasts() {
  const { toasts } = useUi();
  return (
    <div className="toasts" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div className="toast" key={t.id}>
          {t.message}
          {t.undo && (
            <button
              onClick={() => {
                t.undo!();
                dismissToast(t.id);
              }}
            >{say('Undo')}</button>
          )}
        </div>
      ))}
    </div>
  );
}
